"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { ImageInput } from "@/components/ui/ImageInput";
import { Modal } from "@/components/ui/Modal";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface PendingPost {
  id: string;
  image_url: string | null;
  caption: string;
  created_at: string;
  profiles?: { full_name: string; nickname: string | null };
}

interface AdminStory {
  id: string;
  media_url: string;
  caption: string | null;
  expires_at: string;
}

export default function AdminFeedModerationPage() {
  const [pendingPosts, setPendingPosts] = useState<PendingPost[]>([]);
  const [stories, setStories] = useState<AdminStory[]>([]);

  const [storyModal, setStoryModal] = useState(false);
  const [storyMedia, setStoryMedia] = useState("");
  const [storyCaption, setStoryCaption] = useState("");

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/feed", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setPendingPosts(d.pendingPosts || []);
      setStories(d.stories || []);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const ch = supabase
      .channel("admin:feed", { config: { private: true } })
      .on("broadcast", { event: "post_changed" }, () => {
        void loadData();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadData]);

  async function publishStory(e: React.FormEvent) {
    e.preventDefault();
    if (!storyMedia) {
      toast.error("Sube una imagen para la historia.");
      return;
    }
    const res = await fetch("/api/admin/feed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaUrl: storyMedia, caption: storyCaption.trim() || null }),
    });
    if (res.ok) {
      toast.success("Historia oficial publicada por 24 horas.");
      setStoryMedia("");
      setStoryCaption("");
      setStoryModal(false);
      await loadData();
    }
  }

  async function moderatePost(postId: string, approve: boolean) {
    const res = await fetch("/api/admin/feed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postId,
        approve,
        reason: approve ? null : "Rechazada por moderación administrativa",
      }),
    });
    if (res.ok) {
      toast.success(approve ? "Publicación aprobada y visible en el Feed." : "Publicación rechazada.");
      await loadData();
    }
  }

  async function deleteStory(id: string) {
    await fetch(`/api/admin/feed?storyId=${id}`, { method: "DELETE" });
    await loadData();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white">5.11 Gestión y Moderación del Feed</h1>
          <p className="text-xs text-slate-400">
            Gestor de Historias Oficiales (Stories) y Cola de Aprobación previa de publicaciones de usuarios
          </p>
        </div>
        <button
          type="button"
          onClick={() => setStoryModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" /> Subir Historia (Story)
        </button>
      </div>

      {/* Historias Activas */}
      <section className="space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
          Historias Administrativas Activas ({stories.length})
        </h2>
        <div className="flex flex-wrap gap-4">
          {stories.map((s) => (
            <div key={s.id} className="relative w-32 rounded-2xl overflow-hidden border border-sky-500/30 bg-[#0D1117]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.media_url} alt="Story" className="h-40 w-full object-cover" />
              <button
                type="button"
                onClick={() => deleteStory(s.id)}
                className="absolute top-1.5 right-1.5 rounded-lg bg-black/75 p-1 text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              {s.caption && (
                <p className="p-2 text-[10px] text-slate-300 truncate">{s.caption}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Cola de Aprobación */}
      <section className="space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
          Cola de Aprobación Pendiente ({pendingPosts.length})
        </h2>
        {pendingPosts.length === 0 ? (
          <div className="alv-card rounded-2xl p-8 text-center text-xs text-slate-400">
            No hay publicaciones pendientes por revisar.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingPosts.map((p) => (
              <div key={p.id} className="alv-card rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold text-sky-300">
                  Autor: @{p.profiles?.nickname || p.profiles?.full_name}
                </p>
                {p.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.image_url}
                    alt="Pendiente"
                    className="h-52 w-full object-contain rounded-xl bg-black"
                  />
                )}
                <p className="text-xs text-slate-200 whitespace-pre-line">{p.caption}</p>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => moderatePost(p.id, true)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Aprobar Publicación
                  </button>
                  <button
                    type="button"
                    onClick={() => moderatePost(p.id, false)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600/80 hover:bg-rose-600 py-2 text-xs font-bold text-white"
                  >
                    <XCircle className="h-4 w-4" /> Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal open={storyModal} onClose={() => setStoryModal(false)} title="Publicar Historia Oficial">
        <form onSubmit={publishStory} className="space-y-4">
          <ImageInput
            label="Imagen de la Historia (PNG, JPG, SVG o URL)"
            bucket="public"
            folder="stories"
            value={storyMedia}
            onChange={setStoryMedia}
          />
          <input
            type="text"
            maxLength={200}
            value={storyCaption}
            onChange={(e) => setStoryCaption(e.target.value)}
            placeholder="Texto breve de anuncio (opcional)"
            className="w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-xs text-white"
          />
          <button type="submit" className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white">
            Publicar Historia
          </button>
        </form>
      </Modal>
    </div>
  );
}
