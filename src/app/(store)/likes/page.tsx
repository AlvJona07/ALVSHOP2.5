"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Flame, Heart, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { formatMoney } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import {
  MaintenanceAlertModal,
  findMatchingMaintenanceAlert,
} from "@/components/store/StoreAnnouncementModal";

interface LikesPackage {
  id: string;
  name: string;
  category_group?: string;
  subtitle?: string | null;
  likes_amount: number;
  price_usd: string | number;
}

export default function LikesFreeFirePage() {
  const router = useRouter();
  const {
    activeCurrency,
    branding,
    announcements,
    profile,
    walletBalanceUsd,
    openTopupModal,
    refreshUserState,
  } = useApp();
  const [dismissedLikesAlert, setDismissedLikesAlert] = useState(false);

  const likesMaintenance = findMatchingMaintenanceAlert(announcements, { scope: "likes" });
  const likesPaused = Boolean(likesMaintenance?.pause_purchases);

  const [packages, setPackages] = useState<LikesPackage[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<LikesPackage | null>(null);
  const [availableRegions, setAvailableRegions] = useState<Array<{ code: string; name: string }>>([
    { code: "SAC", name: "Sudamérica (SAC)" },
    { code: "US", name: "Latam Norte / EE.UU. (US)" },
    { code: "BR", name: "Brasil (BR)" },
  ]);
  const [dailyEstimate, setDailyEstimate] = useState<{ min: number; max: number } | null>(null);
  const [uid, setUid] = useState("");
  const [region, setRegion] = useState("SAC");
  const [player, setPlayer] = useState<{
    loading: boolean;
    nickname?: string;
    regionNombre?: string | null;
    level?: number | null;
    likes?: number | null;
    foto?: string | null;
    error?: string;
  }>({ loading: false });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/likes")
      .then((r) => r.json())
      .then((d) => {
        setPackages(d.packages || []);
        if (d.packages?.length) setSelectedPkg(d.packages[0]);
        if (Array.isArray(d.hexzOptions?.regions) && d.hexzOptions.regions.length > 0) {
          setAvailableRegions(d.hexzOptions.regions);
        }
        if (d.hexzOptions?.daily_estimate) {
          setDailyEstimate(d.hexzOptions.daily_estimate);
        }
      })
      .catch(() => {});
  }, []);

  // Debounce 600ms para validación de ID de jugador
  useEffect(() => {
    const clean = uid.trim();
    if (clean.length < 6) {
      setPlayer({ loading: false });
      return;
    }
    setPlayer({ loading: true });
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/player/validate?uid=${encodeURIComponent(clean)}&region=${encodeURIComponent(region)}`
        );
        const data = await res.json();
        if (res.ok && data.nickname) {
          if (data.region === "SAC" || data.region === "US" || data.region === "BR") {
            setRegion(data.region);
          }
          setPlayer({
            loading: false,
            nickname: data.nickname,
            regionNombre: data.regionNombre || data.region || null,
            level: data.level ?? null,
            likes: data.likes ?? null,
            foto: data.foto ?? null,
          });
        } else {
          setPlayer({ loading: false, error: data.error || "No se pudo verificar el UID" });
        }
      } catch {
        setPlayer({ loading: false });
      }
    }, 600);
    return () => clearTimeout(t);
  }, [uid, region]);

  async function handleBuyLikes(e: React.FormEvent) {
    e.preventDefault();
    if (likesPaused) {
      toast.error(likesMaintenance?.title || "El servicio de Likes está en mantenimiento temporal.");
      return;
    }
    if (!profile || profile.is_guest) {
      toast.error("Inicia sesión para enviar Likes a tu cuenta.");
      router.push("/login");
      return;
    }
    if (!selectedPkg || uid.trim().length < 6) {
      toast.error("Ingresa un UID válido y selecciona un paquete.");
      return;
    }
    if (Number(walletBalanceUsd) < Number(selectedPkg.price_usd)) {
      toast.error("Saldo insuficiente. Recarga tu billetera desde $1.00 USD.");
      openTopupModal();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: selectedPkg.id,
          uid: uid.trim(),
          region,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo procesar la compra de Likes");

      await refreshUserState();
      toast.success("¡Orden de Likes enviada con éxito!");
      router.push("/perfil?tab=billetera");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al procesar Likes");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      <div className="text-center space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 px-3 py-1 text-xs font-bold text-amber-300">
          <Flame className="h-3.5 w-3.5" /> Impulsa tu Perfil de Jugador
        </span>
        <h1 className="text-3xl font-black text-white">Likes para Free Fire</h1>
        <p className="text-xs text-slate-400">
          Valida tu UID en tiempo real y recibe paquetes de Likes usando el saldo de tu billetera
        </p>
      </div>

      {likesMaintenance && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              <strong className="text-amber-300">{likesMaintenance.title}:</strong>{" "}
              {likesMaintenance.subtitle || likesMaintenance.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedLikesAlert(false)}
            className="text-[11px] font-bold text-amber-300 underline hover:text-white"
          >
            Ver aviso completo
          </button>
        </div>
      )}

      <form onSubmit={handleBuyLikes} className="alv-card rounded-2xl p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-300">UID del Jugador *</label>
            <input
              type="text"
              required
              value={uid}
              onChange={(e) => setUid(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Ej: 1234567890"
              maxLength={16}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#0066FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Región / Servidor</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
            >
              {availableRegions.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
            {dailyEstimate && (
              <p className="text-[10px] text-slate-400 mt-1">
                Entrega estimada: {dailyEstimate.min}–{dailyEstimate.max} likes/día por ID
              </p>
            )}
          </div>
        </div>

        {player.loading && (
          <div className="flex items-center gap-2 text-xs text-sky-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Consultando servidor de Free Fire...
          </div>
        )}
        {player.nickname && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              {player.foto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={player.foto}
                  alt={player.nickname}
                  className="h-10 w-10 rounded-lg object-cover border border-emerald-400/40 bg-slate-900"
                />
              )}
              <div>
                <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> {player.nickname}
                </span>
                {player.regionNombre && (
                  <p className="text-[11px] text-sky-300">Región: {player.regionNombre}</p>
                )}
              </div>
            </div>
            <div className="flex gap-3 text-slate-300">
              {typeof player.level === "number" && (
                <span>
                  Nivel: <strong className="text-white">{player.level}</strong>
                </span>
              )}
              {typeof player.likes === "number" && (
                <span>
                  Likes actuales: <strong className="text-rose-300">{player.likes.toLocaleString("es-ES")}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-4">
          <label className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Selecciona tu paquete de Likes
          </label>

          {(() => {
            const isRow = branding.likes_layout === "row";
            const groups = Array.from(
              new Set(packages.map((p) => p.category_group || "Paquetes de Likes"))
            );
            return groups.map((groupName) => {
              const itemsInGroup = packages.filter(
                (p) => (p.category_group || "Paquetes de Likes") === groupName
              );
              return (
                <div key={groupName} className="space-y-2.5">
                  {groups.length > 1 && (
                    <p className="text-xs font-black text-slate-300 uppercase tracking-wider">
                      {groupName}
                    </p>
                  )}
                  <div
                    className={
                      isRow
                        ? "flex flex-col gap-2.5"
                        : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3"
                    }
                  >
                    {itemsInGroup.map((pkg) => {
                      const active = selectedPkg?.id === pkg.id;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => setSelectedPkg(pkg)}
                          className={cn(
                            "rounded-2xl border p-4 text-left transition",
                            isRow
                              ? "flex items-center justify-between gap-4"
                              : "space-y-2",
                            active
                              ? "bg-[#0066FF]/20 border-[#0066FF] shadow-lg shadow-blue-600/20"
                              : "bg-[#0D1117] border-slate-800 hover:border-sky-500/40"
                          )}
                        >
                          {isRow ? (
                            <>
                              <div className="flex items-center gap-3 min-w-0">
                                <Heart
                                  className={cn(
                                    "h-5 w-5 shrink-0",
                                    active ? "text-rose-400 fill-rose-400" : "text-slate-500"
                                  )}
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-black text-white truncate">
                                    {pkg.name} · +{pkg.likes_amount.toLocaleString("es")} Likes
                                  </p>
                                  {pkg.subtitle && (
                                    <p className="text-[11px] text-slate-400 truncate">
                                      {pkg.subtitle}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="text-sm font-black text-sky-300 shrink-0">
                                {formatMoney(pkg.price_usd, activeCurrency)}
                              </span>
                            </>
                          ) : (
                            <>
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-300 truncate">
                                  {pkg.name}
                                </span>
                                <Heart
                                  className={cn(
                                    "h-4 w-4 shrink-0",
                                    active ? "text-rose-400 fill-rose-400" : "text-slate-500"
                                  )}
                                />
                              </div>
                              <p className="text-lg sm:text-xl font-black text-white">
                                +{pkg.likes_amount.toLocaleString("es")} Likes
                              </p>
                              {pkg.subtitle && (
                                <p className="text-[10px] text-slate-400 line-clamp-1">
                                  {pkg.subtitle}
                                </p>
                              )}
                              <p className="text-sm font-extrabold text-sky-300">
                                {formatMoney(pkg.price_usd, activeCurrency)}
                              </p>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            });
          })()}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Wallet className="h-4 w-4 text-sky-400" />
            <span>
              Tu saldo actual:{" "}
              <strong className="text-sky-300">{formatMoney(walletBalanceUsd, activeCurrency)}</strong>
            </span>
          </div>
          <button
            type="submit"
            disabled={submitting || !selectedPkg || likesPaused}
            className="w-full sm:w-auto rounded-xl alv-glow-btn px-8 py-3 text-sm font-extrabold text-white disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {likesPaused ? "Servicio en Mantenimiento" : "Enviar Likes Ahora"}
          </button>
        </div>
      </form>

      <MaintenanceAlertModal
        announcement={!dismissedLikesAlert ? likesMaintenance : null}
        onClose={() => setDismissedLikesAlert(true)}
      />
    </div>
  );
}
