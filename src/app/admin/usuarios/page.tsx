"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Clock, Edit2, FileSearch, Loader2, Search, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  ADMIN_PERMISSIONS,
  COUNTRIES,
  CUSTOMER_RANKS,
  RANK_MAP,
  type CustomerRank,
  type UserRole,
} from "@/lib/constants";
import { cn, formatRemainingTime } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { useApp } from "@/components/providers/AppProvider";

interface AdminUserRow {
  id: string;
  full_name: string;
  email: string;
  whatsapp_country_code: string;
  whatsapp_number: string;
  country: string | null;
  nickname: string | null;
  age: number | null;
  role: UserRole;
  rank: CustomerRank;
  base_rank: CustomerRank;
  rank_expires_at: string | null;
  admin_permissions: string[];
  is_suspended: boolean;
  created_at: string;
  wallets?: { balance: string | number } | { balance: string | number }[];
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export default function AdminUsersPage() {
  const { profile: me } = useApp();
  const isMainAdmin = me?.role === "admin_principal";

  const [view, setView] = useState<"users" | "audit">("users");
  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [waCode, setWaCode] = useState("");
  const [waNum, setWaNum] = useState("");
  const [country, setCountry] = useState("");
  const [age, setAge] = useState("");
  const [nickname, setNickname] = useState("");
  const [rank, setRank] = useState<CustomerRank>("cliente_g4");
  const [rankExpires, setRankExpires] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [perms, setPerms] = useState<string[]>([]);
  const [balanceDelta, setBalanceDelta] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (countryFilter) params.set("country", countryFilter);
    const res = await fetch(`/api/admin/users?${params}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
    setLoading(false);
  }, [search, countryFilter]);

  const loadAudit = useCallback(async () => {
    if (!isMainAdmin) return;
    const res = await fetch("/api/admin/users?audit=1", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setAuditLogs(d.logs || []);
    }
  }, [isMainAdmin]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (view === "audit") void loadAudit();
  }, [view, loadAudit]);

  function openEdit(u: AdminUserRow) {
    setEditing(u);
    setFullName(u.full_name);
    setWaCode(u.whatsapp_country_code || "+58");
    setWaNum(u.whatsapp_number || "");
    setCountry(u.country || "");
    setAge(u.age ? String(u.age) : "");
    setNickname(u.nickname || "");
    setRank(u.rank);
    setRankExpires(u.rank_expires_at ? u.rank_expires_at.slice(0, 16) : "");
    setRole(u.role);
    setPerms(u.admin_permissions || []);
    setBalanceDelta("");
    setBalanceReason("");
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editing.id,
          fullName,
          whatsappCountryCode: waCode,
          whatsappNumber: waNum,
          country: country || null,
          age: age ? Number(age) : null,
          nickname: nickname || null,
          rank,
          rankExpiresAt: rankExpires ? new Date(rankExpires).toISOString() : null,
          role: editing.id !== me?.id ? role : undefined,
          permissions: role === "admin_secundario" ? perms : undefined,
          balanceDelta: balanceDelta ? Number(balanceDelta) : undefined,
          balanceReason: balanceReason.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al actualizar usuario");
      toast.success("Usuario actualizado correctamente.");
      setEditing(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSuspend(u: AdminUserRow) {
    const next = !u.is_suspended;
    const res = await fetch("/api/admin/users", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: u.id,
        suspended: next,
        reason: next ? "Suspendido por administración" : "Reactivado",
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No se pudo cambiar estado");
      return;
    }
    toast.success(
      next
        ? "Cuenta suspendida y sesiones revocadas al instante vía Kill-Switch."
        : "Cuenta reactivada."
    );
    await loadUsers();
  }

  function getBalance(u: AdminUserRow): string {
    if (!u.wallets) return "0.00";
    const w = Array.isArray(u.wallets) ? u.wallets[0] : u.wallets;
    return Number(w?.balance || 0).toFixed(2);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">5.4 Usuarios y Roles</h1>
          <p className="text-xs text-slate-400">
            Directorio general, 10 grados de Cliente/Revendedor, permisos delegados y revocación Kill-Switch
          </p>
        </div>
        {isMainAdmin && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setView("users")}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-bold border",
                view === "users"
                  ? "bg-[#0066FF] border-[#0066FF] text-white"
                  : "bg-[#0D1117] border-slate-800 text-slate-400"
              )}
            >
              Directorio
            </button>
            <button
              type="button"
              onClick={() => setView("audit")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border",
                view === "audit"
                  ? "bg-[#0066FF] border-[#0066FF] text-white"
                  : "bg-[#0D1117] border-slate-800 text-slate-400"
              )}
            >
              <FileSearch className="h-3.5 w-3.5" /> Auditoría Forense
            </button>
          </div>
        )}
      </div>

      {view === "audit" ? (
        <div className="alv-card rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
              <tr>
                <th className="p-3">Fecha/Hora</th>
                <th className="p-3">Acción</th>
                <th className="p-3">Objetivo</th>
                <th className="p-3">Detalles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="p-3 text-slate-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString("es")}
                  </td>
                  <td className="p-3 font-mono font-bold text-sky-300">{log.action}</td>
                  <td className="p-3 text-slate-300">
                    {log.target_type} · {log.target_id?.slice(0, 12)}
                  </td>
                  <td className="p-3 font-mono text-[11px] text-slate-400 max-w-md truncate">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {/* Buscador y filtro por país */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por Nombre o Correo electrónico..."
                className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-10 pr-4 py-2.5 text-xs text-white"
              />
            </div>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs text-white"
            >
              <option value="">Todos los países</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sky-400">
              <Loader2 className="h-6 w-6 animate-spin mx-auto" />
            </div>
          ) : (
            <div className="alv-card rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3.5">Usuario</th>
                    <th className="p-3.5">País</th>
                    <th className="p-3.5">Rango / Vigencia</th>
                    <th className="p-3.5">Saldo USD</th>
                    <th className="p-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => {
                    const rMeta = RANK_MAP[u.rank];
                    const rem = formatRemainingTime(u.rank_expires_at);
                    return (
                      <tr key={u.id} className={cn(u.is_suspended && "opacity-60 bg-rose-950/20")}>
                        <td className="p-3.5">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>{u.full_name}</span>
                            {u.role !== "user" && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300 uppercase">
                                {u.role.replace("_", " ")}
                              </span>
                            )}
                            {u.is_suspended && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                                SUSPENDIDO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {u.email} {u.nickname ? `· @${u.nickname}` : ""}
                          </div>
                        </td>
                        <td className="p-3.5 text-slate-300">{u.country || "—"}</td>
                        <td className="p-3.5">
                          <span
                            className={cn(
                              "inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold",
                              rMeta?.badgeClass
                            )}
                          >
                            {rMeta?.label}
                          </span>
                          {rem && (
                            <div className="text-[10px] text-amber-300 flex items-center gap-1 mt-1">
                              <Clock className="h-3 w-3" /> {rem}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5 font-mono font-bold text-sky-300">
                          ${getBalance(u)}
                        </td>
                        <td className="p-3.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            title="Editar usuario"
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-bold text-sky-300"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {u.id !== me?.id && u.role !== "admin_principal" && (
                            <button
                              type="button"
                              onClick={() => toggleSuspend(u)}
                              title="Suspender / Reactivar (Kill-Switch)"
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 px-2.5 py-1.5 text-xs font-bold text-rose-300"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modal Edición de Usuario (Icono Lápiz) */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Editar Usuario · ${editing?.full_name}`}
        maxWidthClass="max-w-xl"
      >
        {editing && (
          <form onSubmit={handleSaveUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-300">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">Nickname</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-300">Cód. WhatsApp</label>
                <input
                  type="text"
                  value={waCode}
                  onChange={(e) => setWaCode(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">Número</label>
                <input
                  type="text"
                  value={waNum}
                  onChange={(e) => setWaNum(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">País (ISO-2)</label>
                <input
                  type="text"
                  maxLength={2}
                  value={country}
                  onChange={(e) => setCountry(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Rango / Grado y Vigencia */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="text-xs font-semibold text-sky-400">Grado Cliente / Revendedor</label>
                <select
                  value={rank}
                  onChange={(e) => setRank(e.target.value as CustomerRank)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {CUSTOMER_RANKS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Expiración temporal (vacío = Permanente)
                </label>
                <input
                  type="datetime-local"
                  value={rankExpires}
                  onChange={(e) => setRankExpires(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Ajuste manual de saldo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="text-xs font-semibold text-emerald-400">
                  Ajustar Saldo USD (+ sumar / - restar)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={balanceDelta}
                  onChange={(e) => setBalanceDelta(e.target.value)}
                  placeholder="Ej: 5.00 o -2.50"
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">Motivo del ajuste</label>
                <input
                  type="text"
                  value={balanceReason}
                  onChange={(e) => setBalanceReason(e.target.value)}
                  placeholder="Obligatorio si ajustas saldo"
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Rol Administrativo y Permisos Delegados */}
            {editing.id !== me?.id && (isMainAdmin || editing.role !== "admin_principal") && (
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-amber-300">
                    Jerarquía de Rol del Sistema
                  </label>
                  {role === "admin_secundario" && (
                    <button
                      type="button"
                      onClick={() =>
                        setPerms(
                          perms.length === ADMIN_PERMISSIONS.length
                            ? []
                            : ADMIN_PERMISSIONS.map((p) => p.key)
                        )
                      }
                      className="text-[11px] font-bold text-sky-400 hover:text-sky-300"
                    >
                      {perms.length === ADMIN_PERMISSIONS.length
                        ? "Desmarcar todos"
                        : "Marcar todos los permisos"}
                    </button>
                  )}
                </div>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="user">Usuario (Cliente / Revendedor)</option>
                  <option value="admin_secundario">Admin Secundario (Permisos Delegados)</option>
                  {isMainAdmin && (
                    <option value="admin_principal">Admin Principal (Control Total)</option>
                  )}
                </select>

                {role === "admin_secundario" && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0D1117] p-3 border border-slate-800">
                    {ADMIN_PERMISSIONS.map((p) => {
                      const checked = perms.includes(p.key);
                      return (
                        <label key={p.key} className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setPerms((prev) =>
                                e.target.checked
                                  ? [...prev, p.key]
                                  : prev.filter((x) => x !== p.key)
                              )
                            }
                          />
                          <span>{p.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar Cambios del Usuario"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
