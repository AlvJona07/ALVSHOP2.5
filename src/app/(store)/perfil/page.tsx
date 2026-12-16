"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Award,
  Bell,
  Clock,
  Copy,
  Edit3,
  Grid,
  Heart,
  Key,
  Loader2,
  MessageCircle,
  Package,
  Plus,
  Share2,
  Sparkles,
  Ticket,
  User,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import {
  COUNTRIES,
  formatMoney,
  getCountryMeta,
  ORDER_STATUS_META,
  RANK_MAP,
  WALLET_TX_LABELS,
  type OrderStatus,
} from "@/lib/constants";
import { cn, countWords, formatRemainingTime } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface UserPost {
  id: string;
  image_url: string | null;
  caption: string;
  status: "pending" | "approved" | "rejected";
  likes_count: number;
  comments_count: number;
  created_at: string;
}

interface WalletTx {
  id: string;
  type: string;
  amount: string | number;
  status: string;
  reference: string | null;
  description: string | null;
  created_at: string;
}

interface UserOrder {
  id: string;
  order_code?: string;
  item_snapshot: { name?: string; image_url?: string; stock_linked?: boolean };
  quantity: number;
  net_paid_amount: string | number;
  status: OrderStatus;
  delivery_message: string | null;
  rejection_reason: string | null;
  created_at: string;
}

interface DeliveredCredential {
  account_login: string;
  password: string;
  profile_name: string | null;
  pin: string | null;
  expires_on: string | null;
}

function ProfileContent() {
  const searchParams = useSearchParams();
  const initialTab =
    (searchParams.get("tab") as "posts" | "billetera" | "datos") || "posts";

  const {
    profile,
    effectiveRank,
    walletBalanceUsd,
    activeCurrency,
    branding,
    openTopupModal,
    refreshUserState,
  } = useApp();

  const [tab, setTab] = useState<"posts" | "billetera" | "datos">(initialTab);
  const [posts, setPosts] = useState<UserPost[]>([]);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [orders, setOrders] = useState<UserOrder[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Modal Nueva Publicación
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [postImage, setPostImage] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [creatingPost, setCreatingPost] = useState(false);

  // Modal Editar Perfil
  const [editOpen, setEditOpen] = useState(false);
  const [editAvatar, setEditAvatar] = useState("");
  const [editNickname, setEditNickname] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editAge, setEditAge] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editNewPassword, setEditNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Canje de código promocional / rango
  const [promoCode, setPromoCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);

  // Modal de credenciales entregadas
  const [deliveryModal, setDeliveryModal] = useState<{
    orderId: string;
    items: DeliveredCredential[];
    loading: boolean;
  } | null>(null);

  const loadProfileData = useCallback(async () => {
    if (!profile || profile.is_guest) {
      setLoadingData(false);
      return;
    }
    try {
      const res = await fetch("/api/profile/overview", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setPosts(d.posts || []);
      setTransactions(d.transactions || []);
      setOrders(d.orders || []);
    } finally {
      setLoadingData(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  // Realtime privado de pedidos del usuario + respaldo automático cada 8s mientras haya pedidos activos
  const hasActiveOrders = orders.some(
    (o) => o.status === "new" || o.status === "processing"
  );

  useEffect(() => {
    if (!profile || profile.is_guest) return;
    const supabase = getSupabaseBrowserClient();
    const ch = supabase
      .channel(`orders:user:${profile.id}`, { config: { private: true } })
      .on("broadcast", { event: "order_changed" }, () => {
        void loadProfileData();
        void refreshUserState();
      })
      .subscribe();

    const timer = hasActiveOrders
      ? window.setInterval(() => {
          if (document.visibilityState === "visible") {
            void loadProfileData();
          }
        }, 8000)
      : null;

    return () => {
      if (timer) window.clearInterval(timer);
      void supabase.removeChannel(ch);
    };
  }, [profile, hasActiveOrders, loadProfileData, refreshUserState]);

  function openEditModal() {
    if (!profile) return;
    setEditAvatar(profile.avatar_url || "");
    setEditNickname(profile.nickname || "");
    setEditCountry(profile.country || "");
    setEditAge(profile.age ? String(profile.age) : "");
    setEditBio(profile.bio || "");
    setEditNewPassword("");
    setEditOpen(true);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          avatarUrl: editAvatar || null,
          nickname: !profile?.nickname && editNickname.trim() ? editNickname.trim() : undefined,
          country: editCountry || null,
          age: editAge ? Number(editAge) : null,
          bio: editBio.trim(),
          newPassword: editNewPassword ? editNewPassword : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo actualizar el perfil");

      await refreshUserState();
      setEditOpen(false);
      toast.success("Perfil actualizado correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!profile?.nickname) {
      toast.error("Configura tu Nickname en Editar Perfil antes de publicar.");
      return;
    }
    const words = countWords(postCaption);
    if (words > 250) {
      toast.error("La descripción supera el límite máximo de 250 palabras.");
      return;
    }
    if (!postImage && !postCaption.trim()) {
      toast.error("Sube una imagen o escribe una descripción.");
      return;
    }

    setCreatingPost(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: postImage || null,
          caption: postCaption.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo enviar la publicación");

      toast.success("Publicación enviada a moderación. Será visible tras aprobación del Admin.");
      setPostImage("");
      setPostCaption("");
      setNewPostOpen(false);
      await loadProfileData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al publicar");
    } finally {
      setCreatingPost(false);
    }
  }

  async function handleRedeemCode(e: React.FormEvent) {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setRedeeming(true);
    try {
      const res = await fetch("/api/coupons/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: promoCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Código inválido o expirado");

      if (data.type === "rank") {
        toast.success(
          `¡Felicidades! Ahora tienes el rango ${
            RANK_MAP[data.rank as keyof typeof RANK_MAP]?.label || data.rank
          }`
        );
        setPromoCode("");
        await refreshUserState();
      } else {
        toast.info(
          `Código válido para ${data.discount_percent}% de descuento. Úsalo directamente al comprar en la Tienda.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo canjear el código");
    } finally {
      setRedeeming(false);
    }
  }

  async function viewOrderCredentials(orderId: string) {
    setDeliveryModal({ orderId, items: [], loading: true });
    try {
      const res = await fetch(`/api/orders/${orderId}/delivery`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sin credenciales vinculadas");
      setDeliveryModal({ orderId, items: data.credentials || [], loading: false });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al cargar credenciales");
      setDeliveryModal(null);
    }
  }

  async function shareCompletedOrder(orderId: string) {
    try {
      const res = await fetch(`/api/orders/${orderId}/share`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo compartir la compra");
      toast.success("¡Compra compartida! Quedó en cola de aprobación para el Feed.");
      await loadProfileData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al compartir");
    }
  }

  if (!profile || profile.is_guest) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-5">
        <div className="h-16 w-16 rounded-full alv-story-ring p-1 mx-auto">
          <div className="h-full w-full rounded-full bg-[#0D1117] flex items-center justify-center">
            <User className="h-8 w-8 text-sky-400" />
          </div>
        </div>
        <h1 className="text-2xl font-black text-white">Tu Perfil y Billetera ALV SHOP</h1>
        <p className="text-xs text-slate-400">
          Inicia sesión o regístrate para gestionar tu saldo, ver tus pedidos, canjear códigos de rango y publicar en la comunidad.
        </p>
        <div className="flex justify-center gap-3">
          <Link href="/login" className="rounded-xl alv-glow-btn px-6 py-2.5 text-sm font-bold text-white">
            Iniciar Sesión
          </Link>
          <Link
            href="/registro"
            className="rounded-xl border border-slate-700 px-6 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-800"
          >
            Registrarse
          </Link>
        </div>
      </div>
    );
  }

  const rankMeta = RANK_MAP[effectiveRank];
  const countryMeta = getCountryMeta(profile.country);
  const rankRemaining =
    profile.rank_expires_at && new Date(profile.rank_expires_at).getTime() > Date.now()
      ? formatRemainingTime(profile.rank_expires_at)
      : null;

  const approvedPostsCount = posts.filter((p) => p.status === "approved").length;
  const completedOrdersCount = orders.filter((o) => o.status === "completed").length;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
      {/* 4.1 Cabecera del Perfil (Header Estilo Instagram) */}
      <section className="alv-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 sm:gap-8">
          {/* Avatar Circular con anillo eléctrico o navideño */}
          <div
            className={cn(
              "p-1 rounded-full shrink-0",
              branding.christmas_mode ? "alv-story-ring-christmas" : "alv-story-ring"
            )}
          >
            <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full bg-[#090B10] p-1 overflow-hidden flex items-center justify-center">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.nickname || profile.full_name}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <span className="text-3xl font-black text-sky-400">
                  {(profile.nickname || profile.full_name).charAt(0).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 w-full space-y-4 text-center sm:text-left">
            {/* Identidad, Rango y Botones de Acción Rápida */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-white">
                    {profile.nickname ? `@${profile.nickname}` : profile.full_name}
                  </h1>
                  {countryMeta && (
                    <span className="text-sm" title={countryMeta.name}>
                      {countryMeta.flag}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                      rankMeta?.badgeClass
                    )}
                  >
                    <Award className="h-3 w-3" /> {rankMeta?.label}
                  </span>
                  {rankRemaining && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      <Clock className="h-3 w-3" /> Temporal · {rankRemaining}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openTopupModal}
                  className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Recargar Saldo
                </button>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D1117] border border-slate-700 hover:border-sky-400 px-3.5 py-2 text-xs font-bold text-slate-200 transition"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Editar Perfil
                </button>
              </div>
            </div>

            {profile.bio && <p className="text-xs text-slate-300">{profile.bio}</p>}

            {/* Métricas Rápidas (Estilo IG Stats) */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
              <div className="rounded-xl bg-[#0D1117]/80 p-3 text-center">
                <p className="text-lg font-black text-white">{approvedPostsCount}</p>
                <p className="text-[11px] text-slate-400">Publicaciones</p>
              </div>
              <div className="rounded-xl bg-[#0D1117]/80 p-3 text-center">
                <p className="text-lg font-black text-white">{completedOrdersCount}</p>
                <p className="text-[11px] text-slate-400">Compras</p>
              </div>
              <div
                onClick={openTopupModal}
                className="rounded-xl bg-[#0066FF]/15 border border-sky-500/30 p-3 text-center cursor-pointer hover:border-sky-400 transition"
              >
                <p className="text-sm sm:text-lg font-black text-sky-300 truncate">
                  {formatMoney(walletBalanceUsd, activeCurrency)}
                </p>
                <p className="text-[11px] text-sky-200/80">Saldo Disponible</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pestañas de Navegación del Perfil (Tabs Estilo IG) */}
      <div className="border-b border-slate-800 flex items-center justify-around">
        {[
          { key: "posts", label: "Publicaciones", icon: Grid },
          { key: "billetera", label: "Billetera y Pedidos", icon: Wallet },
          { key: "datos", label: "Cuenta y Códigos", icon: Ticket },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 text-xs font-extrabold uppercase tracking-wider border-b-2 transition",
                active
                  ? "border-[#0066FF] text-sky-400"
                  : "border-transparent text-slate-400 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Cuadrícula de Publicaciones (Grid 3 columnas estilo Instagram) */}
      {tab === "posts" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">
              Tus publicaciones aprobadas aparecen públicamente en la Comunidad.
            </p>
            <button
              type="button"
              onClick={() => {
                if (!profile.nickname) {
                  toast.info("Primero elige tu Nickname único en Editar Perfil.");
                  openEditModal();
                  return;
                }
                setNewPostOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Nueva Publicación
            </button>
          </div>

          {loadingData ? (
            <div className="py-12 text-center text-sky-400">
              <Loader2 className="h-6 w-6 animate-spin mx-auto" />
            </div>
          ) : posts.length === 0 ? (
            <div className="alv-card rounded-2xl p-12 text-center space-y-2">
              <Sparkles className="h-8 w-8 text-sky-400 mx-auto" />
              <p className="text-sm font-bold text-white">Aún no tienes publicaciones</p>
              <p className="text-xs text-slate-400">
                Comparte tus compras o sube tu primera foto para la comunidad de ALV SHOP.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="group relative aspect-square rounded-xl bg-[#111827] border border-slate-800 overflow-hidden"
                >
                  {post.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={post.image_url}
                      alt={post.caption}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full p-3 flex items-center justify-center text-center text-xs text-slate-300 line-clamp-5">
                      {post.caption}
                    </div>
                  )}

                  {post.status !== "approved" && (
                    <span
                      className={cn(
                        "absolute top-2 left-2 rounded-md px-2 py-0.5 text-[10px] font-bold backdrop-blur-md",
                        post.status === "pending"
                          ? "bg-amber-500/85 text-slate-950"
                          : "bg-rose-600/90 text-white"
                      )}
                    >
                      {post.status === "pending" ? "Pendiente de aprobación" : "Rechazada"}
                    </span>
                  )}

                  <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-4 text-xs font-bold text-white">
                    <span className="flex items-center gap-1">
                      <Heart className="h-4 w-4 fill-white" /> {post.likes_count}
                    </span>
                    <span className="flex items-center gap-1">
                      <MessageCircle className="h-4 w-4 fill-white" /> {post.comments_count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Billetera, Historial de Transacciones y Mis Pedidos */}
      {tab === "billetera" && (
        <div className="space-y-8">
          <div className="alv-card rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
                Balance Disponible
              </p>
              <p className="text-3xl font-black text-white mt-1">
                {formatMoney(walletBalanceUsd, activeCurrency)}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Equivalente base: ${Number(walletBalanceUsd).toFixed(2)} USD · Recarga mínima $1.00 USD
              </p>
            </div>
            <button
              type="button"
              onClick={openTopupModal}
              className="rounded-xl alv-glow-btn px-6 py-3 text-xs font-extrabold text-white flex items-center gap-2"
            >
              <Plus className="h-4 w-4" /> Recargar con Binance Pay o Manual
            </button>
          </div>

          {/* Mis Pedidos y Credenciales Entregadas */}
          <div className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Package className="h-4 w-4 text-sky-400" /> Mis Compras y Órdenes ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <p className="text-xs text-slate-400 rounded-xl bg-[#0D1117] border border-slate-800 p-4">
                Aún no has realizado pedidos en la tienda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {orders.map((o) => {
                  const st = ORDER_STATUS_META[o.status];
                  return (
                    <div
                      key={o.id}
                      className="alv-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            {o.item_snapshot?.name || "Producto"} × {o.quantity}
                          </span>
                          <span
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-[10px] font-bold",
                              st.badgeClass
                            )}
                          >
                            {st.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          <code className="font-mono font-bold text-sky-300">
                            {o.order_code || `#${o.id.slice(0, 8)}`}
                          </code>{" "}
                          · {new Date(o.created_at).toLocaleString("es")} · Pagado:{" "}
                          <strong className="text-sky-300">
                            {formatMoney(o.net_paid_amount, activeCurrency)}
                          </strong>
                        </p>
                        {o.delivery_message && (
                          <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 mt-1">
                            {o.delivery_message}
                          </p>
                        )}
                        {o.rejection_reason && (
                          <p className="text-xs text-rose-300 mt-1">Motivo: {o.rejection_reason}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {o.status === "completed" && o.item_snapshot?.stock_linked && (
                          <button
                            type="button"
                            onClick={() => viewOrderCredentials(o.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                          >
                            <Key className="h-3.5 w-3.5" /> Ver Credenciales
                          </button>
                        )}
                        {o.status === "completed" && profile.nickname && (
                          <button
                            type="button"
                            onClick={() => shareCompletedOrder(o.id)}
                            title="Compartir orden exitosa en el Feed"
                            className="inline-flex items-center gap-1 rounded-xl bg-[#0D1117] border border-slate-700 hover:border-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-200"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Compartir
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Historial Cronológico de Transacciones */}
          <div className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Historial de Movimientos de Billetera
            </h2>
            {transactions.length === 0 ? (
              <p className="text-xs text-slate-400 rounded-xl bg-[#0D1117] border border-slate-800 p-4">
                No hay movimientos registrados todavía.
              </p>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx) => {
                  const num = Number(tx.amount);
                  const positive = num > 0;
                  const meta = WALLET_TX_LABELS[tx.type] || {
                    label: tx.type,
                    positive,
                  };
                  return (
                    <div
                      key={tx.id}
                      className="rounded-xl bg-[#0D1117] border border-slate-800 px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">{meta.label}</p>
                        {tx.description && (
                          <p className="text-[11px] text-slate-400 truncate">{tx.description}</p>
                        )}
                        <p className="text-[10px] text-slate-500">
                          {new Date(tx.created_at).toLocaleString("es")}
                          {tx.reference ? ` · Ref: ${tx.reference.slice(0, 16)}` : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={cn(
                            "text-sm font-black",
                            positive ? "text-emerald-400" : "text-rose-400"
                          )}
                        >
                          {positive ? "+" : ""}
                          {formatMoney(num, activeCurrency)}
                        </p>
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                          {tx.status === "credited"
                            ? "Acreditado"
                            : tx.status === "pending"
                            ? "Pendiente"
                            : "Rechazado"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Mis Datos de Cuenta y Canje de Códigos */}
      {tab === "datos" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="alv-card rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
              Ficha Personal de Cuenta
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Nombre completo</dt>
                <dd className="font-bold text-white">{profile.full_name}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Correo electrónico</dt>
                <dd className="font-bold text-white">{profile.email}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">WhatsApp registrado</dt>
                <dd className="font-bold text-white">
                  {profile.whatsapp_country_code} {profile.whatsapp_number || "—"}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Nickname Comunidad</dt>
                <dd className="font-bold text-sky-400">
                  {profile.nickname ? `@${profile.nickname}` : "Sin configurar"}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">País / Edad</dt>
                <dd className="font-bold text-white">
                  {countryMeta ? `${countryMeta.flag} ${countryMeta.name}` : "—"} ·{" "}
                  {profile.age ? `${profile.age} años` : "—"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Grado / Rango activo</dt>
                <dd className="font-bold text-emerald-300">{rankMeta?.label}</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-6">
            <form onSubmit={handleRedeemCode} className="alv-card rounded-2xl p-6 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-sky-400 flex items-center gap-2">
                <Ticket className="h-4 w-4" /> Canjear Código Promocional o de Rango
              </h2>
              <p className="text-xs text-slate-400">
                Ingresa tu código VIP para subir de grado (Cliente Especial o Revendedor) de forma temporal o permanente.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="EJ: VIP-NAVIDAD-2026"
                  className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#0066FF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={redeeming || !promoCode.trim()}
                  className="rounded-xl alv-glow-btn px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
                >
                  {redeeming ? "..." : "Canjear"}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-2 gap-3">
              <Link
                href="/soporte"
                className="alv-card alv-card-hover rounded-2xl p-4 flex items-center gap-3 text-xs font-bold text-white"
              >
                <MessageCircle className="h-5 w-5 text-sky-400" />
                <span>Atención y Soporte</span>
              </Link>
              <Link
                href="/notificaciones"
                className="alv-card alv-card-hover rounded-2xl p-4 flex items-center gap-3 text-xs font-bold text-white"
              >
                <Bell className="h-5 w-5 text-amber-400" />
                <span>Alertas Push</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Modal: + Nueva Publicación (máx 250 palabras) */}
      <Modal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        title="Nueva Publicación para la Comunidad"
        subtitle="Pasará por revisión administrativa antes de aparecer en el Feed público"
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <ImageInput
            label="Fotografía de la publicación"
            bucket="public"
            folder="feed"
            allowSvg={false}
            value={postImage}
            onChange={setPostImage}
          />
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label className="font-semibold text-slate-300">Descripción</label>
              <span
                className={cn(
                  "font-mono",
                  countWords(postCaption) > 250 ? "text-rose-400 font-bold" : "text-slate-400"
                )}
              >
                {countWords(postCaption)} / 250 palabras
              </span>
            </div>
            <textarea
              rows={4}
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
              placeholder="Comparte tu experiencia con la comunidad ALV SHOP..."
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-sm text-white focus:border-[#0066FF] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={creatingPost || countWords(postCaption) > 250}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {creatingPost ? "Enviando..." : "Enviar a Moderación"}
          </button>
        </form>
      </Modal>

      {/* Modal: Editar Perfil */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Editar Mi Perfil"
        subtitle="Actualiza tu foto, datos sociales y contraseña"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <ImageInput
            label="Foto de Perfil (Avatar)"
            bucket="public"
            folder="avatars"
            allowSvg={false}
            value={editAvatar}
            onChange={setEditAvatar}
          />
          {!profile.nickname && (
            <div>
              <label className="text-xs font-semibold text-slate-300">
                Definir Nickname único (una vez guardado es permanente)
              </label>
              <input
                type="text"
                value={editNickname}
                onChange={(e) => setEditNickname(e.target.value)}
                placeholder="ej: carlos_gamer"
                maxLength={24}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300">País</label>
              <select
                value={editCountry}
                onChange={(e) => setEditCountry(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
              >
                <option value="">Seleccionar...</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Edad</label>
              <input
                type="number"
                min={10}
                max={120}
                value={editAge}
                onChange={(e) => setEditAge(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Biografía corta</label>
            <textarea
              rows={2}
              maxLength={300}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 p-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">
              Cambiar contraseña (dejar en blanco para conservar la actual)
            </label>
            <input
              type="password"
              minLength={8}
              value={editNewPassword}
              onChange={(e) => setEditNewPassword(e.target.value)}
              placeholder="Nueva contraseña segura"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {savingProfile ? "Guardando..." : "Guardar Cambios"}
          </button>
        </form>
      </Modal>

      {/* Modal: Credenciales de Streaming Entregadas */}
      <Modal
        open={Boolean(deliveryModal)}
        onClose={() => setDeliveryModal(null)}
        title="Credenciales Digitales Entregadas"
        subtitle="Descifradas de forma segura exclusivamente para tu sesión"
      >
        {deliveryModal?.loading ? (
          <div className="py-8 text-center text-sky-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
          </div>
        ) : (
          <div className="space-y-3">
            {deliveryModal?.items.map((cred, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[#0D1117] border border-emerald-500/30 p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Usuario / Correo:</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(cred.account_login);
                      toast.success("Usuario copiado");
                    }}
                    className="font-mono font-bold text-white flex items-center gap-1.5 hover:text-sky-400"
                  >
                    {cred.account_login} <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Contraseña:</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(cred.password);
                      toast.success("Contraseña copiada");
                    }}
                    className="font-mono font-bold text-emerald-300 flex items-center gap-1.5 hover:text-emerald-200"
                  >
                    {cred.password} <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                {cred.profile_name && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Perfil asignado:</span>
                    <strong className="text-sky-300">{cred.profile_name}</strong>
                  </div>
                )}
                {cred.pin && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">PIN de perfil:</span>
                    <strong className="font-mono text-amber-300">{cred.pin}</strong>
                  </div>
                )}
                {cred.expires_on && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Vigencia hasta:</span>
                    <span className="text-slate-200">{cred.expires_on}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-400">Cargando perfil...</div>}>
      <ProfileContent />
    </Suspense>
  );
}
