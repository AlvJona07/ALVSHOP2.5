"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  DollarSign,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

interface DashboardStats {
  revenue_usd: number;
  cost_usd: number;
  topups_usd: number;
  orders_by_status: Record<string, number>;
  pending_topups: number;
  pending_posts: number;
  open_tickets: number;
  users_total: number;
  users_new: number;
  wallet_liability_usd: number;
  daily: { day: string; revenue: number; orders: number }[];
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setStats(d.stats || null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-20 text-center text-sky-400">
        <Loader2 className="h-7 w-7 animate-spin mx-auto" />
      </div>
    );
  }

  const revenue = Number(stats?.revenue_usd || 0);
  const cost = Number(stats?.cost_usd || 0);
  const netProfit = revenue - cost;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">5.1 Dashboard y Analítica</h1>
        <p className="text-xs text-slate-400">
          Rendimiento financiero, gastos operativos y colas de atención en tiempo real (últimos 30 días)
        </p>
      </div>

      {/* KPIs Financieros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="alv-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ingresos Netos (Ventas)</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-white">${revenue.toFixed(2)} USD</p>
          <p className="text-[11px] text-slate-400">
            Costos estimados: <span className="text-rose-300">${cost.toFixed(2)} USD</span>
          </p>
        </div>

        <div className="alv-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Utilidad / Margen Neto</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          <p className="text-2xl font-black text-sky-300">${netProfit.toFixed(2)} USD</p>
          <p className="text-[11px] text-slate-400">
            Recargas acreditadas: ${Number(stats?.topups_usd || 0).toFixed(2)}
          </p>
        </div>

        <div className="alv-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Saldo Global en Billeteras</span>
            <Wallet className="h-4 w-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-white">
            ${Number(stats?.wallet_liability_usd || 0).toFixed(2)} USD
          </p>
          <p className="text-[11px] text-slate-400">Liquidez disponible de clientes</p>
        </div>

        <div className="alv-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Comunidad Registrada</span>
            <Users className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black text-white">{stats?.users_total || 0}</p>
          <p className="text-[11px] text-emerald-400">+{stats?.users_new || 0} nuevos (30d)</p>
        </div>
      </div>

      {/* Alertas Operativas Rápidas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/admin/pedidos"
          className="alv-card alv-card-hover rounded-2xl p-4 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-400">Pedidos Nuevos</p>
            <p className="text-xl font-black text-amber-300">
              {stats?.orders_by_status?.new || 0}
            </p>
          </div>
          <ShoppingBag className="h-6 w-6 text-amber-400" />
        </Link>

        <Link
          href="/admin/saldo"
          className="alv-card alv-card-hover rounded-2xl p-4 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-400">Recargas por Verificar</p>
            <p className="text-xl font-black text-sky-300">{stats?.pending_topups || 0}</p>
          </div>
          <AlertCircle className="h-6 w-6 text-sky-400" />
        </Link>

        <Link
          href="/admin/feed"
          className="alv-card alv-card-hover rounded-2xl p-4 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-400">Posts en Moderación</p>
            <p className="text-xl font-black text-violet-300">{stats?.pending_posts || 0}</p>
          </div>
          <ImageIcon className="h-6 w-6 text-violet-400" />
        </Link>

        <Link
          href="/admin/soporte"
          className="alv-card alv-card-hover rounded-2xl p-4 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-400">Tickets de Soporte Abiertos</p>
            <p className="text-xl font-black text-emerald-300">{stats?.open_tickets || 0}</p>
          </div>
          <MessageSquare className="h-6 w-6 text-emerald-400" />
        </Link>
      </div>

      {/* Serie Diaria de Ventas */}
      <section className="alv-card rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
          Evolución Diaria de Ventas Confirmadas
        </h2>
        {!stats?.daily?.length ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Aún no se registran órdenes completadas en los últimos 30 días.
          </p>
        ) : (
          <div className="space-y-2">
            {stats.daily.slice(-14).map((d) => (
              <div key={d.day} className="flex items-center gap-3 text-xs">
                <span className="w-24 font-mono text-slate-400">{d.day}</span>
                <div className="flex-1 h-3 rounded-full bg-[#0D1117] overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(6, (Number(d.revenue) / Math.max(1, revenue)) * 100))}%`,
                    }}
                    className="h-full rounded-full bg-gradient-to-r from-[#0066FF] to-sky-400"
                  />
                </div>
                <span className="w-28 text-right font-bold text-white">
                  ${Number(d.revenue).toFixed(2)} ({d.orders})
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
