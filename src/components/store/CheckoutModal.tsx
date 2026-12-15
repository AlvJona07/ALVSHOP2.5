"use client";

import React, { useEffect, useMemo, useState } from "react";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Heart,
  Loader2,
  QrCode,
  Search,
  ShoppingBag,
  Tag,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";
import { BinanceVerifierPanel } from "@/components/store/BinanceVerifierPanel";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney, usdToLocalCharge } from "@/lib/constants";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";

export interface CatalogCustomField {
  id: string;
  label: string;
  field_key: string;
  field_type: string;
  validation: "numbers" | "letters" | "alphanumeric" | "email" | "any";
  is_required: boolean;
  max_length: number;
  placeholder: string | null;
  use_player_validator: boolean;
}

export interface PurchasableItem {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price_usd: string | number;
  stock_available: number | null;
  stock_batch_id: string | null;
  external_provider?: string | null;
  external_product_id?: string | null;
  min_quantity?: number;
  max_quantity?: number;
  unit_divisor?: number;
  default_quantity?: number;
  font_family?: string | null;
  custom_fields: CatalogCustomField[];
}

interface CheckoutModalProps {
  item: PurchasableItem | null;
  onClose: () => void;
  initialQuantity?: number;
  initialFieldValues?: Record<string, string>;
}

export function CheckoutModal({
  item,
  onClose,
  initialQuantity,
  initialFieldValues,
}: CheckoutModalProps) {
  const router = useRouter();
  const {
    profile,
    activeCurrency,
    walletBalanceUsd,
    paymentMethods,
    openTopupModal,
    refreshUserState,
  } = useApp();

  const [quantity, setQuantity] = useState(1);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [playerInfo, setPlayerInfo] = useState<{
    loading: boolean;
    nickname?: string;
    region?: string | null;
    regionNombre?: string | null;
    level?: number | null;
    likes?: number | null;
    foto?: string | null;
    sePuedeEnviar?: boolean;
    error?: string;
  }>({ loading: false });

  const [couponDraft, setCouponDraft] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPercent: number;
  } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [paymentKind, setPaymentKind] = useState<"wallet" | "binance_pay" | "manual">("wallet");
  const [manualMethodId, setManualMethodId] = useState("");
  const [manualRef, setManualRef] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Si elige Binance Pay, primero creamos la orden NEW y mostramos el panel verificador
  const [pendingBinanceOrder, setPendingBinanceOrder] = useState<{
    orderId: string;
    orderCode?: string;
    netPaidUsd: string;
  } | null>(null);

  const minQty = Math.max(1, Number(item?.min_quantity || 1));
  const maxQty = Math.max(minQty, Number(item?.max_quantity || minQty));
  const unitDivisor = Math.max(1, Number(item?.unit_divisor || 1));
  const defaultQty = Math.min(maxQty, Math.max(minQty, Number(item?.default_quantity || minQty)));

  useEffect(() => {
    const startQty = initialQuantity
      ? Math.min(maxQty, Math.max(minQty, initialQuantity))
      : defaultQty;
    setQuantity(startQty);

    const prefilled: Record<string, string> = {};
    if (initialFieldValues && item) {
      for (const [k, v] of Object.entries(initialFieldValues)) {
        if (v) prefilled[k] = v;
      }
      // Si el ítem tiene un campo de jugador con clave distinta (ej. player_id_1), lo rellena automáticamente
      if (initialFieldValues.player_id) {
        const playerField = item.custom_fields.find(
          (f) =>
            f.use_player_validator ||
            f.field_type === "player_id" ||
            /player|jugador|uid/i.test(f.field_key)
        );
        if (playerField && !prefilled[playerField.field_key]) {
          prefilled[playerField.field_key] = initialFieldValues.player_id;
        }
      }
    }
    setFieldValues(prefilled);
    setPlayerInfo({ loading: false });
    setCouponDraft("");
    setAppliedCoupon(null);
    setPaymentKind("wallet");
    setManualRef("");
    setReceiptPath("");
    setPendingBinanceOrder(null);
  }, [item?.id, item?.min_quantity, initialQuantity, initialFieldValues, minQty, maxQty, item]);

  // Validador en vivo de ID de jugador (Debounce 600ms - Sección 6.7.1 Nivel 2)
  const validatorField = useMemo(
    () => item?.custom_fields.find((f) => f.use_player_validator),
    [item]
  );
  const validatorValue = validatorField ? fieldValues[validatorField.field_key] || "" : "";

  useEffect(() => {
    if (!validatorField) return;
    const clean = validatorValue.trim();
    if (clean.length < 5) {
      setPlayerInfo({ loading: false });
      return;
    }

    setPlayerInfo({ loading: true });
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ uid: clean });
        if (item?.external_provider && item.external_product_id) {
          params.set("provider", item.external_provider);
          if (item.external_provider === "rels_store" || item.external_provider === "hexz") {
            params.set("productoId", item.external_product_id);
          }
        }
        const res = await fetch(`/api/player/validate?${params.toString()}`);
        const data = await res.json();
        if (res.ok && data.nickname) {
          setPlayerInfo({
            loading: false,
            nickname: data.nickname,
            region: data.region ?? null,
            regionNombre: data.regionNombre ?? null,
            level: data.level ?? null,
            likes: data.likes ?? null,
            foto: data.foto ?? null,
            sePuedeEnviar:
              typeof data.sePuedeEnviar === "boolean" ? data.sePuedeEnviar : undefined,
          });
        } else {
          setPlayerInfo({
            loading: false,
            error: data.error || "ID no encontrado o servicio temporalmente ocupado",
          });
        }
      } catch {
        setPlayerInfo({ loading: false });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [validatorField, validatorValue, item?.external_provider, item?.external_product_id]);

  const binanceMethod = useMemo(
    () => paymentMethods.find((m) => m.kind === "binance_pay" && m.allow_checkout),
    [paymentMethods]
  );
  const manualMethods = useMemo(
    () => paymentMethods.filter((m) => m.kind === "manual" && m.allow_checkout),
    [paymentMethods]
  );
  const selectedManualMethod = useMemo(
    () => manualMethods.find((m) => m.id === manualMethodId) || manualMethods[0] || null,
    [manualMethods, manualMethodId]
  );

  const amounts = useMemo(() => {
    if (!item) {
      return { subtotalUsd: "0.00", discountUsd: "0.00", netUsd: "0.00" };
    }
    const unit = new Decimal(item.price_usd || 0).div(unitDivisor);
    const sub = unit.mul(quantity).toDecimalPlaces(4);
    const disc = appliedCoupon
      ? sub.mul(appliedCoupon.discountPercent).div(100).toDecimalPlaces(2, Decimal.ROUND_DOWN)
      : new Decimal(0);
    const net = Decimal.max(0, sub.sub(disc));
    return {
      subtotalUsd: sub.toFixed(2),
      discountUsd: disc.toFixed(2),
      netUsd: net.toFixed(2),
    };
  }, [item, quantity, appliedCoupon, unitDivisor]);

  const hasEnoughWallet = useMemo(() => {
    return new Decimal(walletBalanceUsd || 0).gte(new Decimal(amounts.netUsd || 0));
  }, [walletBalanceUsd, amounts.netUsd]);

  if (!item) return null;

  async function handleApplyCoupon() {
    if (!couponDraft.trim()) return;
    setCheckingCoupon(true);
    try {
      const res = await fetch("/api/coupons/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponDraft.trim(), previewOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cupón inválido");
      if (data.discount_percent) {
        setAppliedCoupon({
          code: couponDraft.trim().toUpperCase(),
          discountPercent: Number(data.discount_percent),
        });
        toast.success(`Cupón aplicado (-${data.discount_percent}%)`);
      } else {
        toast.info("Este es un código de Rango. Canjéalo en tu Perfil para activar precios especiales.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cupón no válido");
    } finally {
      setCheckingCoupon(false);
    }
  }

  function validateCustomInputs(): boolean {
    if (!item) return false;
    for (const f of item.custom_fields) {
      const val = (fieldValues[f.field_key] || "").trim();
      if (f.is_required && !val) {
        toast.error(`El campo "${f.label}" es obligatorio.`);
        return false;
      }
      if (!val) continue;
      if (val.length > f.max_length) {
        toast.error(`"${f.label}" supera los ${f.max_length} caracteres.`);
        return false;
      }
      if (f.validation === "numbers" && !/^[0-9]+$/.test(val)) {
        toast.error(`"${f.label}" solo acepta números.`);
        return false;
      }
      if (f.validation === "letters" && !/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+$/.test(val)) {
        toast.error(`"${f.label}" solo acepta letras.`);
        return false;
      }
      if (f.validation === "alphanumeric" && !/^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ ]+$/.test(val)) {
        toast.error(`"${f.label}" solo acepta letras y números.`);
        return false;
      }
      if (f.validation === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        toast.error(`"${f.label}" debe ser un correo válido.`);
        return false;
      }
    }
    return true;
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    if (!validateCustomInputs()) return;

    if (paymentKind === "wallet" && !hasEnoughWallet) {
      toast.error("Saldo insuficiente en tu billetera.");
      return;
    }
    if (paymentKind === "manual" && !manualRef.trim() && !receiptPath) {
      toast.error("Ingresa la referencia o sube el comprobante de pago.");
      return;
    }

    setSubmitting(true);
    try {
      const targetCurrency =
        paymentKind === "binance_pay"
          ? "USDT"
          : paymentKind === "manual" && selectedManualMethod
          ? selectedManualMethod.currency_code
          : activeCurrency.code;

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          quantity,
          currency: targetCurrency,
          paymentKind,
          paymentMethodId:
            paymentKind === "binance_pay"
              ? binanceMethod?.id
              : paymentKind === "manual"
              ? selectedManualMethod?.id
              : null,
          couponCode: appliedCoupon?.code || null,
          customFields: fieldValues,
          paymentReference: manualRef.trim() || null,
          receiptPath: receiptPath || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo procesar el pedido");

      await refreshUserState();

      if (paymentKind === "binance_pay") {
        setPendingBinanceOrder({
          orderId: data.order_id,
          orderCode: data.order_code,
          netPaidUsd: Number(data.net_paid_amount).toFixed(2),
        });
        toast.info(
          `Orden ${data.order_code || ""} reservada. Ahora ingresa tu Transaction ID o sube tu captura.`
        );
        return;
      }

      toast.success(
        data.status === "completed"
          ? `¡Pedido ${data.order_code || ""} entregado automáticamente!`
          : `¡Pedido ${data.order_code || ""} registrado con éxito!`
      );
      onClose();
      router.push("/perfil?tab=billetera");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al crear la orden");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={pendingBinanceOrder ? "Validar Pago con Binance Pay" : `Comprar · ${item.name}`}
      subtitle={
        pendingBinanceOrder
          ? `Pedido ${pendingBinanceOrder.orderCode || "#" + pendingBinanceOrder.orderId.slice(0, 8)} · Validación Binance Pay`
          : maxQty > 1 || minQty > 1
          ? `Completa los datos para procesar tu pedido (mín. ${minQty}, máx. ${maxQty} unidades)`
          : "Completa los datos para procesar tu pedido (1 unidad por orden)"
      }
      maxWidthClass="max-w-xl"
    >
      {!profile || profile.is_guest ? (
        <div className="py-6 text-center space-y-4">
          <ShoppingBag className="h-10 w-10 text-sky-400 mx-auto" />
          <p className="text-sm text-slate-300">
            Inicia sesión para completar tu compra y recibir entrega inmediata en tu cuenta.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/login"
              onClick={onClose}
              className="rounded-xl alv-glow-btn px-5 py-2.5 text-sm font-bold text-white"
            >
              Iniciar Sesión
            </Link>
            <Link
              href="/registro"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-200"
            >
              Registrarse
            </Link>
          </div>
        </div>
      ) : pendingBinanceOrder ? (
        <BinanceVerifierPanel
          purpose="order"
          orderId={pendingBinanceOrder.orderId}
          expectedUsdt={pendingBinanceOrder.netPaidUsd}
          binanceMethod={binanceMethod}
          onVerified={async () => {
            await refreshUserState();
            onClose();
            router.push("/perfil?tab=billetera");
          }}
        />
      ) : (
        <form onSubmit={handleCheckoutSubmit} className="space-y-4">
          {/* Resumen de producto y cantidad */}
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1117] border border-slate-800 p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{item.name}</p>
              <p className="text-xs text-sky-400 font-semibold">
                {unitDivisor > 1
                  ? `$${new Decimal(item.price_usd || 0).div(unitDivisor).toFixed(4)} ${activeCurrency.code} c/u`
                  : `${formatMoney(item.price_usd, activeCurrency)} c/u`}
              </p>
              {item.stock_available !== null && (
                <p className="text-[11px] text-emerald-400 mt-0.5">
                  Stock automático disponible: {item.stock_available}
                </p>
              )}
            </div>
            {maxQty > 1 || minQty > 1 ? (
              <div className="shrink-0 flex flex-col items-end gap-1">
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] border border-slate-700 p-1">
                  <button
                    type="button"
                    disabled={quantity <= minQty}
                    onClick={() => setQuantity((q) => Math.max(minQty, q - 1))}
                    className="h-7 w-7 rounded-lg bg-[#0D1117] hover:bg-slate-800 text-sm font-black text-white disabled:opacity-40"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={minQty}
                    max={maxQty}
                    value={quantity}
                    onChange={(e) => {
                      const num = Math.floor(Number(e.target.value));
                      if (!Number.isFinite(num)) return;
                      setQuantity(Math.min(maxQty, Math.max(minQty, num)));
                    }}
                    className="w-14 bg-transparent text-center text-xs font-black text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="h-7 w-7 rounded-lg bg-[#0D1117] hover:bg-slate-800 text-sm font-black text-white disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
                <span className="text-[10px] text-slate-400">
                  Mín: {minQty} · Máx: {maxQty}
                </span>
              </div>
            ) : (
              <div className="shrink-0 rounded-lg bg-[#111827] border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-300">
                1 unidad
              </div>
            )}
          </div>

          {/* Campos personalizados dinámicos del ítem */}
          {item.custom_fields.length > 0 && (
            <div className="space-y-3 rounded-xl bg-[#0D1117] border border-slate-800 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
                Datos requeridos para la entrega
              </p>
              {item.custom_fields.map((field) => (
                <div key={field.id} className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">
                    {field.label} {field.is_required && <span className="text-rose-400">*</span>}
                  </label>
                  <input
                    type={field.field_type === "email" ? "email" : "text"}
                    required={field.is_required}
                    maxLength={field.max_length}
                    placeholder={field.placeholder || ""}
                    value={fieldValues[field.field_key] || ""}
                    onChange={(e) => {
                      let v = e.target.value;
                      if (field.validation === "numbers") v = v.replace(/[^0-9]/g, "");
                      setFieldValues((prev) => ({ ...prev, [field.field_key]: v }));
                    }}
                    className="w-full rounded-xl bg-[#111827] border border-slate-700 px-3 py-2 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  {field.use_player_validator && (
                    <div className="pt-1 text-xs">
                      {playerInfo.loading ? (
                        <span className="inline-flex items-center gap-1.5 text-sky-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verificando jugador...
                        </span>
                      ) : playerInfo.nickname ? (
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5 space-y-1.5">
                          <div className="flex items-center gap-2.5">
                            {playerInfo.foto && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={playerInfo.foto}
                                alt={playerInfo.nickname}
                                className="h-10 w-10 rounded-lg object-cover border border-emerald-400/40 bg-slate-900 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs truncate">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{playerInfo.nickname}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                                {(playerInfo.regionNombre || playerInfo.region) && (
                                  <span>
                                    Región:{" "}
                                    <strong className="text-sky-300">
                                      {playerInfo.regionNombre || playerInfo.region}
                                    </strong>
                                  </span>
                                )}
                                {typeof playerInfo.level === "number" && (
                                  <span>
                                    Nivel:{" "}
                                    <strong className="text-white">{playerInfo.level}</strong>
                                  </span>
                                )}
                                {typeof playerInfo.likes === "number" && (
                                  <span className="inline-flex items-center gap-0.5 text-rose-300 font-semibold">
                                    <Heart className="h-3 w-3 fill-rose-400 text-rose-400" />{" "}
                                    {playerInfo.likes.toLocaleString("es-ES")}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {playerInfo.sePuedeEnviar === false && (
                            <p className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-1">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              Esta cuenta no cumple requisitos de regalos (Región Sur / Latam Norte US y Nivel 15+).
                            </p>
                          )}
                        </div>
                      ) : playerInfo.error ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 text-[11px]">
                          <Search className="h-3 w-3" /> {playerInfo.error}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Cupón promocional */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={couponDraft}
                onChange={(e) => setCouponDraft(e.target.value.toUpperCase())}
                placeholder="Código de cupón (opcional)"
                className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-9 pr-3 py-2 text-xs font-mono text-white focus:border-[#0066FF] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyCoupon}
              disabled={checkingCoupon || !couponDraft.trim()}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {checkingCoupon ? "..." : "Aplicar"}
            </button>
          </div>

          {/* Selector de método de pago */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Método de Pago
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentKind("wallet")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition",
                  paymentKind === "wallet"
                    ? "bg-[#0066FF]/20 border-[#0066FF] text-white"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                )}
              >
                <Wallet className="h-4 w-4 text-sky-400" />
                <span>Mi Saldo</span>
              </button>

              <button
                type="button"
                disabled={!binanceMethod}
                onClick={() => setPaymentKind("binance_pay")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition disabled:opacity-40",
                  paymentKind === "binance_pay"
                    ? "bg-amber-500/20 border-amber-400 text-amber-200"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                )}
              >
                <Zap className="h-4 w-4 text-amber-400" />
                <span>Binance Pay</span>
              </button>

              <button
                type="button"
                disabled={manualMethods.length === 0}
                onClick={() => setPaymentKind("manual")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition disabled:opacity-40",
                  paymentKind === "manual"
                    ? "bg-[#0066FF]/20 border-[#0066FF] text-white"
                    : "bg-[#0D1117] border-slate-800 text-slate-400 hover:text-white"
                )}
              >
                <Building2 className="h-4 w-4 text-sky-400" />
                <span>Manual</span>
              </button>
            </div>
          </div>

          {paymentKind === "wallet" && hasEnoughWallet && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="text-emerald-300 font-bold">
                  Saldo disponible: {formatMoney(walletBalanceUsd, activeCurrency)}
                </p>
                <p className="text-[11px] text-slate-400">
                  Saldo restante tras compra:{" "}
                  {formatMoney(
                    Decimal.max(
                      0,
                      new Decimal(walletBalanceUsd || 0).sub(new Decimal(amounts.netUsd || 0))
                    ).toFixed(2),
                    activeCurrency
                  )}
                </p>
              </div>
              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-black text-emerald-300">
                Listo para pagar
              </span>
            </div>
          )}

          {paymentKind === "wallet" && !hasEnoughWallet && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-200">
                Saldo disponible: {formatMoney(walletBalanceUsd, activeCurrency)} (insuficiente).
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openTopupModal();
                }}
                className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 shrink-0"
              >
                + Recargar Saldo
              </button>
            </div>
          )}

          {paymentKind === "binance_pay" && binanceMethod && (
            <div className="space-y-3 rounded-xl bg-[#0D1117] border border-amber-500/35 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wider text-amber-400">
                  Datos de pago · Binance Pay ({binanceMethod.currency_code})
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  0% Comisión
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div>
                    <p className="text-[11px] text-slate-400">Binance Pay ID receptor</p>
                    <div className="flex items-center gap-1.5">
                      <code className="text-sm font-mono font-bold text-sky-400">
                        {binanceMethod.binance_pay_id || "Configurar en Panel Admin → Monedas"}
                      </code>
                      {binanceMethod.binance_pay_id && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(binanceMethod.binance_pay_id!);
                            toast.success("Binance Pay ID copiado");
                          }}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                          title="Copiar Pay ID"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {binanceMethod.binance_email && (
                    <p className="text-[11px] text-slate-300">
                      Correo: <strong className="text-white">{binanceMethod.binance_email}</strong>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-300">
                    Monto exacto a enviar:{" "}
                    <strong className="text-amber-300">{amounts.netUsd} USDT</strong>
                  </p>
                </div>

                {binanceMethod.qr_image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={binanceMethod.qr_image_url}
                    alt="QR Binance Pay"
                    className="h-20 w-20 rounded-lg object-contain bg-white p-1 shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-lg bg-[#111827] border border-slate-800 flex flex-col items-center justify-center text-amber-400 shrink-0">
                    <QrCode className="h-6 w-6" />
                    <span className="text-[9px] text-slate-400">QR Pay</span>
                  </div>
                )}
              </div>

              {binanceMethod.instructions && (
                <p className="text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                  {binanceMethod.instructions}
                </p>
              )}

              <p className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded-lg px-2.5 py-1.5">
                Al pulsar el botón inferior, se creará tu código de pedido (<code>ALVSHOP_...</code>) y podrás ingresar tu <strong>Número de Referencia / Transaction ID</strong> o subir tu <strong>Capture / Comprobante</strong> para que el bot lo verifique.
              </p>
            </div>
          )}

          {paymentKind === "manual" && selectedManualMethod && (
            <div className="space-y-3 rounded-xl bg-[#0D1117] border border-slate-800 p-3.5">
              <select
                value={selectedManualMethod.id}
                onChange={(e) => setManualMethodId(e.target.value)}
                className="w-full rounded-xl bg-[#111827] border border-slate-700 px-3 py-2 text-xs font-bold text-white"
              >
                {manualMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.currency_code})
                  </option>
                ))}
              </select>
              {selectedManualMethod.instructions && (
                <p className="text-xs text-slate-300">{selectedManualMethod.instructions}</p>
              )}
              <input
                type="text"
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                placeholder="Número de referencia del pago"
                className="w-full rounded-xl bg-[#111827] border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <ImageInput
                label="Comprobante de pago"
                bucket="private"
                folder="orders"
                allowSvg={false}
                allowExternalUrl={false}
                value={receiptPath}
                onChange={setReceiptPath}
              />
            </div>
          )}

          {/* Desglose financiero exacto */}
          <div className="rounded-xl bg-[#0D1117] border border-sky-500/25 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal</span>
              <span>{formatMoney(amounts.subtotalUsd, activeCurrency)}</span>
            </div>
            {Number(amounts.discountUsd) > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Descuento ({appliedCoupon?.code})</span>
                <span>-{formatMoney(amounts.discountUsd, activeCurrency)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black text-white pt-1.5 border-t border-slate-800">
              <span>Total Neto a Pagar</span>
              <span className="text-sky-400">
                {paymentKind === "binance_pay"
                  ? `${amounts.netUsd} USDT`
                  : `${formatMoney(amounts.netUsd, activeCurrency)} ($${usdToLocalCharge(
                      amounts.netUsd,
                      { rate_to_usd: 1, decimals: 2 }
                    )} USD)`}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              (paymentKind === "wallet" && !hasEnoughWallet) ||
              (item.stock_available !== null && item.stock_available < quantity)
            }
            className="w-full rounded-xl alv-glow-btn py-3.5 text-sm font-extrabold text-white disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {paymentKind === "binance_pay"
              ? "Continuar a Verificación Binance Pay"
              : paymentKind === "wallet"
              ? "Confirmar y Pagar con Billetera"
              : "Enviar Orden y Comprobante"}
          </button>
        </form>
      )}
    </Modal>
  );
}
