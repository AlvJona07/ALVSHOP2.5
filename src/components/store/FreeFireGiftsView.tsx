"use client";

import React, { useMemo, useState } from "react";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  CheckCircle2,
  Gift,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { getFontCss } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import type { CatalogNode } from "@/components/store/CatalogExplorer";

interface VerifiedPlayer {
  nickname: string;
  region?: string | null;
  regionNombre?: string | null;
  level?: number | null;
  likes?: number | null;
  foto?: string | null;
  sePuedeEnviar?: boolean;
}

export function isGiftCounterItem(item: { name: string; slug: string }): boolean {
  return /fragmento|caja|cofre|evo/i.test(`${item.name} ${item.slug}`);
}

export function isGiftPassItem(item: { name: string; slug: string }): boolean {
  return /pase|booyah|membres/i.test(`${item.name} ${item.slug}`);
}

export function isFreeFireGiftItem(item: { name: string; slug: string }): boolean {
  return isGiftCounterItem(item) || isGiftPassItem(item);
}

function formatLikesCompact(likes?: number | null): string {
  if (likes === null || likes === undefined) return "—";
  if (likes >= 1000) return `${(likes / 1000).toFixed(1)}K`;
  return String(likes);
}

interface FreeFireGiftsViewProps {
  items: CatalogNode[];
  fallbackImage?: string | null;
  purchasesPaused?: boolean;
  pausedLabel?: string | null;
  onBuy: (params: {
    item: CatalogNode;
    quantity: number;
    playerId: string;
    giftMessage: string;
  }) => void;
}

export function FreeFireGiftsView({
  items,
  fallbackImage,
  purchasesPaused = false,
  pausedLabel = null,
  onBuy,
}: FreeFireGiftsViewProps) {
  const { activeCurrency, branding, profile, effectiveRank, refreshUserState } = useApp();

  const [uid, setUid] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [player, setPlayer] = useState<VerifiedPlayer | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [giftMessage, setGiftMessage] = useState(
    () => profile?.default_gift_message || branding.default_gift_message || ""
  );
  const [savingDefaultMsg, setSavingDefaultMsg] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [draftQuantities, setDraftQuantities] = useState<Record<string, string>>({});

  const isResellerOrAdmin =
    Boolean(profile && !profile.is_guest) &&
    (effectiveRank.startsWith("revendedor_") ||
      profile?.role === "admin_principal" ||
      profile?.role === "admin_secundario");
  const canEditGiftMessage =
    branding.allow_reseller_gift_message !== false ||
    profile?.role === "admin_principal" ||
    profile?.role === "admin_secundario";

  async function savePersonalGiftMessage() {
    setSavingDefaultMsg(true);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultGiftMessage: giftMessage.trim() }),
      });
      if (!res.ok) throw new Error("No se pudo guardar tu mensaje");
      await refreshUserState();
      toast.success("Mensaje de regalo guardado como tu predeterminado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingDefaultMsg(false);
    }
  }

  const passItems = useMemo(() => items.filter((i) => isGiftPassItem(i)), [items]);
  const counterItems = useMemo(
    () => items.filter((i) => !isGiftPassItem(i)),
    [items]
  );

  function getBounds(item: CatalogNode): { min: number; max: number; isCounter: boolean } {
    const isPass = isGiftPassItem(item);
    if (isPass) {
      const min = Math.max(1, Number(item.min_quantity || 1));
      const max = Math.max(min, Number(item.max_quantity || 1));
      return { min, max, isCounter: max > 1 };
    }
    const isCounter = isGiftCounterItem(item) || (item.max_quantity || 1) > 1;
    const configuredMin = Number(item.min_quantity || 0);
    const min = isCounter ? (configuredMin >= 1 ? configuredMin : 10) : 1;
    const isBox = /caja|cofre/i.test(`${item.name} ${item.slug}`);
    const defaultMax = isBox ? 500 : 1450;
    const max = isCounter
      ? Math.max(min, Number(item.max_quantity && item.max_quantity > 1 ? item.max_quantity : defaultMax))
      : 1;
    return { min, max, isCounter };
  }

  function getQty(item: CatalogNode): number {
    const { min, max } = getBounds(item);
    const saved = quantities[item.id];
    if (saved === undefined) {
      const def = Number(item.default_quantity || min);
      return Math.min(max, Math.max(min, def));
    }
    return Math.min(max, Math.max(min, saved));
  }

  function setItemQty(item: CatalogNode, next: number) {
    const { min, max } = getBounds(item);
    const clamped = Math.min(max, Math.max(min, Math.floor(next) || min));
    setQuantities((prev) => ({ ...prev, [item.id]: clamped }));
    setDraftQuantities((prev) => ({ ...prev, [item.id]: String(clamped) }));
  }

  function commitDraftQty(item: CatalogNode): number {
    const { min, max } = getBounds(item);
    const raw = draftQuantities[item.id];
    if (raw === undefined) return getQty(item);
    const parsed = raw.trim() === "" ? min : Math.floor(Number(raw));
    if (!Number.isFinite(parsed) || parsed < min) {
      setItemQty(item, min);
      if (raw.trim() !== "") {
        toast.info(`La cantidad mínima para ${item.name} es ${min}.`);
      }
      return min;
    }
    if (parsed > max) {
      setItemQty(item, max);
      toast.info(`La cantidad máxima para ${item.name} es ${max}.`);
      return max;
    }
    setItemQty(item, parsed);
    return parsed;
  }

  async function handleVerifyId(e?: React.FormEvent) {
    e?.preventDefault();
    const cleanUid = uid.replace(/[^0-9]/g, "");
    if (cleanUid.length < 5) {
      toast.error("Ingresa un UID válido de Free Fire.");
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch(
        `/api/player/validate?uid=${encodeURIComponent(cleanUid)}`
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.nickname) {
        setPlayer(null);
        setVerifyError(d.error || "No se encontró el jugador. Revisa el UID.");
        return;
      }
      setPlayer({
        nickname: d.nickname,
        region: d.region ?? null,
        regionNombre: d.regionNombre ?? d.region ?? null,
        level: d.level ?? null,
        likes: d.likes ?? null,
        foto: d.foto ?? null,
        sePuedeEnviar: d.sePuedeEnviar !== false,
      });
    } catch {
      setVerifyError("No pudimos verificar el ID en este momento.");
    } finally {
      setVerifying(false);
    }
  }

  function handleSelectAndBuy(item: CatalogNode) {
    if (purchasesPaused) {
      toast.error(pausedLabel || "Esta categoría está en mantenimiento temporal.");
      return;
    }
    const cleanUid = uid.replace(/[^0-9]/g, "");
    if (cleanUid.length < 5) {
      toast.error("Primero ingresa y verifica el UID del jugador en el paso 1.");
      return;
    }
    if (player && player.sePuedeEnviar === false) {
      toast.error("Esta cuenta no cumple los requisitos de región o nivel (mín. nivel 15).");
      return;
    }
    const finalQty = commitDraftQty(item);
    setSelectedId(item.id);
    onBuy({
      item,
      quantity: finalQty,
      playerId: cleanUid,
      giftMessage: giftMessage.trim(),
    });
  }

  return (
    <div className="space-y-6">
      {/* PASO 1: INGRESA EL ID DEL JUGADOR */}
      <section className="alv-card rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-sky-400" />
          <h3 className="text-base sm:text-lg font-black text-white">
            1. Ingresa el ID del Jugador
          </h3>
        </div>

        <form onSubmit={handleVerifyId} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-300">
              UID del Jugador <span className="text-rose-400">*</span>
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={uid}
                onChange={(e) => {
                  setUid(e.target.value.replace(/[^0-9]/g, ""));
                  setPlayer(null);
                  setVerifyError(null);
                }}
                placeholder="Ej. 29386038"
                className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#0066FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifying || uid.trim().length < 5}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-black transition disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Verificar ID
              </button>
            </div>
          </div>

          {verifyError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{verifyError}</span>
            </div>
          )}

          {player && (
            <div
              className={cn(
                "rounded-2xl border p-3.5 sm:p-4 flex items-center gap-3.5",
                player.sePuedeEnviar !== false
                  ? "bg-[#111D35]/90 border-sky-500/40"
                  : "bg-amber-950/30 border-amber-500/40"
              )}
            >
              {player.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={player.foto}
                  alt={player.nickname}
                  className="h-14 w-14 rounded-xl object-cover border border-sky-400/40 shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
                  <UserCheck className="h-6 w-6 text-sky-300" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm sm:text-base font-black text-white truncate">
                  {player.nickname}
                </p>
                <p className="text-[11px] font-mono text-slate-300">UID: {uid}</p>
                <p
                  className={cn(
                    "text-xs font-bold flex items-center gap-1",
                    player.sePuedeEnviar !== false ? "text-emerald-400" : "text-amber-300"
                  )}
                >
                  {player.sePuedeEnviar !== false ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Cuenta verificada • Listo para recargar
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" /> Región no compatible o nivel menor a 15
                    </>
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-0.5">
                  {player.regionNombre && (
                    <span>
                      Región: <strong className="text-white uppercase">{player.regionNombre}</strong>
                    </span>
                  )}
                  {player.level !== null && player.level !== undefined && (
                    <span>
                      Nivel: <strong className="text-white">{player.level}</strong>
                    </span>
                  )}
                  {player.likes !== null && player.likes !== undefined && (
                    <span>
                      Likes: <strong className="text-white">{formatLikesCompact(player.likes)}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Mensaje opcional para regalo (editable por admin y revendedores/clientes si está habilitado) */}
          {canEditGiftMessage && (
            <div className="pt-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Gift className="h-3.5 w-3.5 text-sky-400" />
                  Mensaje para tu regalo (opcional)
                </label>
                {isResellerOrAdmin && (
                  <button
                    type="button"
                    disabled={savingDefaultMsg}
                    onClick={savePersonalGiftMessage}
                    className="text-[11px] font-bold text-sky-400 hover:text-sky-300 disabled:opacity-50"
                  >
                    {savingDefaultMsg ? "Guardando..." : "Guardar como predeterminado"}
                  </button>
                )}
              </div>
              <input
                type="text"
                maxLength={88}
                value={giftMessage}
                onChange={(e) => setGiftMessage(e.target.value.slice(0, 88))}
                placeholder={branding.default_gift_message || "Ej. Feliz cumple crack"}
                className="mt-1.5 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm text-white focus:border-[#0066FF] focus:outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {88 - giftMessage.length} caracteres restantes
              </p>
            </div>
          )}
        </form>
      </section>

      {/* PASO 2: ELIGE TU PAQUETE */}
      <section className="space-y-5">
        <div>
          <h3 className="text-base sm:text-lg font-black text-white">2. Elige tu paquete</h3>
          <p className="text-xs text-slate-400">
            El precio final se confirma antes de descontar tu saldo.
          </p>
        </div>

        {/* PASES (Inicializan en 1) */}
        {passItems.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Pases
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {passItems.map((item) => {
                const img = item.image_url || fallbackImage;
                const isSelected = selectedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={purchasesPaused}
                    onClick={() => handleSelectAndBuy(item)}
                    className={cn(
                      "text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition disabled:opacity-50 disabled:cursor-not-allowed",
                      isSelected
                        ? "bg-[#111D35] border-sky-400 shadow-lg shadow-sky-500/20"
                        : "alv-card alv-card-hover"
                    )}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img} alt={item.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-6 w-6 text-amber-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className="text-sm sm:text-base font-black text-white truncate"
                          style={{
                            fontFamily: getFontCss(item.font_family) || "var(--alv-font-catalog)",
                          }}
                        >
                          {item.name}
                        </p>
                        <p className="text-sm font-black text-sky-300 mt-0.5">
                          {formatMoney(item.price_usd, activeCurrency)}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-xl alv-glow-btn px-3 py-2 text-xs font-extrabold text-white shrink-0 inline-flex items-center gap-1">
                      <ShoppingCart className="h-3.5 w-3.5" /> {purchasesPaused ? "En pausa" : "Comprar"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* FRAGMENTOS EVOLUTIVOS Y CAJAS (Contador iniciando en 10, +/- 1 o editable) */}
        {counterItems.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Fragmentos Evolutivos y Cajas
            </p>
            <div className="space-y-3">
              {counterItems.map((item) => {
                const img = item.image_url || fallbackImage;
                const { min, max, isCounter } = getBounds(item);
                const qty = getQty(item);
                const unitDivisor = Math.max(1, Number(item.unit_divisor || 1));
                const unitPrice = new Decimal(String(item.price_usd || 0)).div(unitDivisor);
                const totalPrice = unitPrice.mul(qty).toDecimalPlaces(2, Decimal.ROUND_UP).toNumber();
                const isSelected = selectedId === item.id;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-2xl border p-4 sm:p-5 transition space-y-3",
                      isSelected
                        ? "bg-[#111D35] border-sky-400 shadow-lg shadow-sky-500/20"
                        : "alv-card"
                    )}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="h-14 w-14 rounded-xl bg-[#0D1117] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img} alt={item.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-7 w-7 text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4
                          className="text-sm sm:text-base font-black text-white"
                          style={{
                            fontFamily: getFontCss(item.font_family) || "var(--alv-font-catalog)",
                          }}
                        >
                          {item.name}
                        </h4>
                        {isCounter && (
                          <p className="text-xs text-slate-400 mt-0.5">
                            Elige cuántos quieres (mín {min.toLocaleString("es")} - máx{" "}
                            {max.toLocaleString("es")})
                          </p>
                        )}
                        <p className="text-xs text-slate-300 mt-0.5">
                          Precio por unidad:{" "}
                          <strong className="text-white">
                            ${unitPrice.toFixed(unitPrice.lt(0.1) ? 4 : 2)} {activeCurrency.code}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                      {isCounter ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={qty <= min}
                            onClick={() => setItemQty(item, qty - 1)}
                            className="h-9 w-9 rounded-xl bg-[#0D1117] border border-slate-700 hover:border-sky-500/50 text-base font-black text-white disabled:opacity-40"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={draftQuantities[item.id] ?? String(qty)}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/[^0-9]/g, "");
                              setDraftQuantities((prev) => ({ ...prev, [item.id]: digits }));
                              if (digits !== "") {
                                const num = Math.floor(Number(digits));
                                if (Number.isFinite(num) && num >= min && num <= max) {
                                  setQuantities((prev) => ({ ...prev, [item.id]: num }));
                                }
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitDraftQty(item);
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={() => commitDraftQty(item)}
                            className="w-20 h-9 rounded-xl bg-[#0D1117] border border-slate-700 text-center text-sm font-black text-white focus:border-[#0066FF] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={qty >= max}
                            onClick={() => setItemQty(item, qty + 1)}
                            className="h-9 w-9 rounded-xl bg-[#0D1117] border border-slate-700 hover:border-sky-500/50 text-base font-black text-white disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="rounded-lg bg-[#0D1117] border border-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300">
                          1 unidad
                        </span>
                      )}

                      <div className="flex items-center gap-3 ml-auto">
                        <span className="text-base sm:text-lg font-black text-sky-300">
                          {formatMoney(totalPrice, activeCurrency)}
                        </span>
                        <button
                          type="button"
                          disabled={purchasesPaused}
                          onClick={() => handleSelectAndBuy(item)}
                          className="rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" /> {purchasesPaused ? "En pausa" : "Comprar"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
