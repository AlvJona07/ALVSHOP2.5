"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Eye, Key, Loader2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

interface StockBatch {
  id: string;
  name: string;
  service: string;
  description: string | null;
  is_active: boolean;
  available: number;
  assigned: number;
  warranty: number;
  expired: number;
}

interface StockItem {
  id: string;
  account_login: string;
  profile_name: string | null;
  expires_on: string | null;
  status: "available" | "assigned" | "warranty" | "expired";
  order_id: string | null;
  notes: string | null;
  created_at: string;
}

export default function AdminStockStreamingPage() {
  const [batches, setBatches] = useState<StockBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [items, setItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal Lote
  const [batchModal, setBatchModal] = useState(false);
  const [batchName, setBatchName] = useState("");
  const [batchService, setBatchService] = useState("Netflix");
  const [batchDesc, setBatchDesc] = useState("");

  // Modal Agregar Cuentas Cifradas
  const [itemModal, setItemModal] = useState(false);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [profileName, setProfileName] = useState("");
  const [pin, setPin] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [saving, setSaving] = useState(false);

  const [revealedSecret, setRevealedSecret] = useState<{
    login: string;
    password: string;
    pin: string | null;
  } | null>(null);

  const loadBatches = useCallback(async () => {
    const res = await fetch("/api/admin/stock", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      const list: StockBatch[] = d.batches || [];
      setBatches(list);
      if (!selectedBatchId && list.length > 0) setSelectedBatchId(list[0].id);
    }
    setLoading(false);
  }, [selectedBatchId]);

  const loadItems = useCallback(async () => {
    if (!selectedBatchId) return;
    const qs = new URLSearchParams({ batchId: selectedBatchId });
    if (statusFilter) qs.set("status", statusFilter);
    const res = await fetch(`/api/admin/stock?${qs}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.items || []);
    }
  }, [selectedBatchId, statusFilter]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_batch",
          name: batchName,
          service: batchService,
          description: batchDesc,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al crear lote");
      toast.success("Lote de Stock Streaming creado.");
      setBatchModal(false);
      setBatchName("");
      setBatchDesc("");
      setSelectedBatchId(d.batchId);
      await loadBatches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBatchId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_items",
          batchId: selectedBatchId,
          items: [
            {
              account_login: login.trim(),
              password,
              profile_name: profileName.trim() || null,
              pin: pin.trim() || null,
              expires_on: expiresOn || null,
            },
          ],
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al cifrar y guardar credencial");
      toast.success("Cuenta cifrada con AES-256-GCM y agregada al inventario.");
      setLogin("");
      setPassword("");
      setProfileName("");
      setPin("");
      setItemModal(false);
      await loadBatches();
      await loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function changeItemStatus(itemId: string, status: string) {
    const res = await fetch("/api/admin/stock", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, status }),
    });
    if (res.ok) {
      toast.success("Estado actualizado.");
      await loadBatches();
      await loadItems();
    }
  }

  async function revealItemSecret(itemId: string) {
    const res = await fetch(`/api/admin/stock?revealId=${itemId}`);
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "No autorizado");
      return;
    }
    setRevealedSecret(d.secret);
  }

  async function deleteItem(itemId: string) {
    if (!confirm("¿Eliminar esta cuenta del stock?")) return;
    const res = await fetch(`/api/admin/stock?itemId=${itemId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Cuenta eliminada.");
      await loadBatches();
      await loadItems();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">5.6 Stock Streaming (Cifrado AES-256-GCM)</h1>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Almacenado en esquema aislado private · Despacho concurrente con SKIP LOCKED
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setBatchModal(true)}
            className="rounded-xl bg-[#111827] border border-sky-500/40 px-4 py-2 text-xs font-bold text-sky-300"
          >
            + Nuevo Lote / Servicio
          </button>
          {selectedBatchId && (
            <button
              type="button"
              onClick={() => setItemModal(true)}
              className="inline-flex items-center gap-1 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-4 w-4" /> Cargar Cuenta / Perfil
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sky-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      ) : (
        <>
          {/* Tarjetas de Lotes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {batches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBatchId(b.id)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition space-y-2",
                  selectedBatchId === b.id
                    ? "bg-[#0066FF]/20 border-[#0066FF]"
                    : "alv-card hover:border-sky-500/40"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-sky-400">{b.service}</span>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                    {b.available} disp.
                  </span>
                </div>
                <p className="text-sm font-black text-white truncate">{b.name}</p>
                <p className="text-[10px] text-slate-400">
                  Vendidas: {b.assigned} · Garantía: {b.warranty} · Vencidas: {b.expired}
                </p>
              </button>
            ))}
          </div>

          {/* Filtro por estado e inventario del lote */}
          {selectedBatchId && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { k: "", l: "Todos" },
                  { k: "available", l: "Disponible" },
                  { k: "assigned", l: "Vendido / Asignado" },
                  { k: "warranty", l: "En Garantía / Reposición" },
                  { k: "expired", l: "Vencido" },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setStatusFilter(f.k)}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-bold border",
                      statusFilter === f.k
                        ? "bg-[#0066FF] border-[#0066FF] text-white"
                        : "bg-[#0D1117] border-slate-800 text-slate-400"
                    )}
                  >
                    {f.l}
                  </button>
                ))}
              </div>

              <div className="alv-card rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Correo / Usuario</th>
                      <th className="p-3.5">Perfil</th>
                      <th className="p-3.5">Vencimiento</th>
                      <th className="p-3.5">Estado</th>
                      <th className="p-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td className="p-3.5 font-mono text-white">{it.account_login}</td>
                        <td className="p-3.5 text-slate-300">{it.profile_name || "Cuenta completa"}</td>
                        <td className="p-3.5 text-slate-400">{it.expires_on || "—"}</td>
                        <td className="p-3.5">
                          <select
                            value={it.status}
                            onChange={(e) => changeItemStatus(it.id, e.target.value)}
                            className="rounded-lg bg-[#0D1117] border border-slate-700 px-2 py-1 text-xs text-white"
                          >
                            <option value="available">Disponible</option>
                            <option value="assigned">Vendido/Asignado</option>
                            <option value="warranty">En Garantía</option>
                            <option value="expired">Vencido</option>
                          </select>
                        </td>
                        <td className="p-3.5 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => revealItemSecret(it.id)}
                            title="Descifrar clave (auditado)"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {it.status !== "assigned" && (
                            <button
                              type="button"
                              onClick={() => deleteItem(it.id)}
                              className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Nuevo Lote */}
      <Modal
        open={batchModal}
        onClose={() => setBatchModal(false)}
        title="Crear Lote / Servicio de Stock Streaming"
      >
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-300">Plataforma / Servicio *</label>
            <input
              type="text"
              required
              value={batchService}
              onChange={(e) => setBatchService(e.target.value)}
              placeholder="Netflix, Disney+, Max, Spotify, Crunchyroll..."
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Nombre del Lote *</label>
            <input
              type="text"
              required
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="Ej: Disney+ Cuenta Completa 30 Días"
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <textarea
            rows={2}
            value={batchDesc}
            onChange={(e) => setBatchDesc(e.target.value)}
            placeholder="Notas internas..."
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white"
          >
            Guardar Lote
          </button>
        </form>
      </Modal>

      {/* Modal Cargar Cuenta */}
      <Modal
        open={itemModal}
        onClose={() => setItemModal(false)}
        title="Cargar Credencial al Lote (Cifrado AES-256-GCM)"
      >
        <form onSubmit={handleAddAccount} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-300">Correo / Usuario *</label>
            <input
              type="text"
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Contraseña (se cifrará en servidor) *</label>
            <input
              type="text"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-300">Perfil</label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Perfil 1"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">PIN</label>
              <input
                type="text"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="1234"
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Vence</label>
              <input
                type="date"
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-2 py-2 text-xs text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white"
          >
            {saving ? "Cifrando..." : "Guardar en Stock"}
          </button>
        </form>
      </Modal>

      {/* Modal Secreto Revelado */}
      <Modal
        open={Boolean(revealedSecret)}
        onClose={() => setRevealedSecret(null)}
        title="Credencial Descifrada (Acceso Registrado en Auditoría)"
      >
        {revealedSecret && (
          <div className="space-y-2 rounded-xl bg-[#0D1117] border border-emerald-500/30 p-4 text-xs font-mono">
            <p className="flex items-center gap-2 text-slate-300">
              <Key className="h-4 w-4 text-emerald-400" /> Usuario: <strong>{revealedSecret.login}</strong>
            </p>
            <p className="text-emerald-300">Contraseña: <strong>{revealedSecret.password}</strong></p>
            {revealedSecret.pin && <p className="text-amber-300">PIN: <strong>{revealedSecret.pin}</strong></p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
