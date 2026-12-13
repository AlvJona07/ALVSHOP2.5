"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Heart,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Shield,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { cn, countWords, formatRelativeTime } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { ImageInput } from "@/components/ui/ImageInput";

interface StoryItem {
  id: string;
  media_url: string;
  caption: string | null;
  created_at: string;
  author: {
    id: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
  };
}

interface FeedComment {
  id: string;
  body: string;
  created_at: string;
  author: { display_name: string; nickname: string | null; role: string };
}

interface FeedPostItem {
  id: string;
  kind: "user_post" | "order_success" | "admin_post";
  image_url: string | null;
  caption: string;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  created_at: string;
  author: {
    id: string;
    display_name: string;
    nickname: string | null;
    avatar_url: string | null;
    role: string;
  };
  comments: FeedComment[];
}

export default function ComunidadFeedPage() {
  const { profile, branding } = useApp();
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [postImage, setPostImage] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [submittingPost, setSubmittingPost] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const canModerate =
    profile &&
    !profile.is_guest &&
    (profile.role === "admin_principal" ||
      (profile.role === "admin_secundario" && profile.admin_permissions.includes("feed")));

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch("/api/feed", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setStories(d.stories || []);
      setPosts(d.posts || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  async function toggleLike(postId: string) {
    if (!profile || profile.is_guest) {
      toast.error("Inicia sesión para dar Me Gusta.");
      return;
    }
    try {
      const res = await fetch(`/api/feed/${postId}/like`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "No se pudo procesar");
      }
      await loadFeed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    }
  }

  async function submitComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const body = (commentDrafts[postId] || "").trim();
    if (!body) return;
    if (!profile || profile.is_guest || !profile.nickname) {
      toast.error("Necesitas iniciar sesión y tener un Nickname configurado para comentar.");
      return;
    }

    try {
      const res = await fetch(`/api/feed/${postId}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "No se pudo comentar");

      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      await loadFeed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al comentar");
    }
  }

  async function handleDeletePost(postId: string) {
    if (!confirm("¿Eliminar esta publicación permanentemente?")) return;
    const res = await fetch(`/api/feed/${postId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Publicación eliminada.");
      await loadFeed();
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (countWords(postCaption) > 250) {
      toast.error("Máximo 250 palabras.");
      return;
    }
    setSubmittingPost(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: postImage || null, caption: postCaption.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Error al enviar publicación");
      toast.success("Publicación enviada a la cola de aprobación administrativa.");
      setPostImage("");
      setPostCaption("");
      setNewPostOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSubmittingPost(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      {/* Cabecera */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-white">Comunidad ALV SHOP</h1>
          <p className="text-xs text-slate-400">
            Anuncios oficiales, órdenes entregadas y publicaciones de clientes
          </p>
        </div>
        {profile && !profile.is_guest && (
          <button
            type="button"
            onClick={() => {
              if (!profile.nickname) {
                toast.error("Configura primero tu Nickname en tu Perfil.");
                return;
              }
              setNewPostOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl alv-glow-btn px-4 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-4 w-4" /> Publicar
          </button>
        )}
      </div>

      {/* 4.2 Barra Superior de Historias (Stories) con protagonismo Administrativo */}
      <section className="alv-card rounded-2xl p-4 overflow-x-auto">
        <div className="flex items-center gap-4 min-w-max">
          {stories.length === 0 ? (
            <div className="flex items-center gap-3 text-xs text-slate-400 py-1">
              <div
                className={cn(
                  "p-0.5 rounded-full",
                  branding.christmas_mode ? "alv-story-ring-christmas" : "alv-story-ring"
                )}
              >
                <div className="h-14 w-14 rounded-full bg-[#090B10] flex items-center justify-center font-black text-sky-400 text-xs">
                  ALV
                </div>
              </div>
              <span>Aquí aparecerán las historias y anuncios rápidos de Administración.</span>
            </div>
          ) : (
            stories.map((story) => {
              const isMainAdmin = story.author.role === "admin_principal";
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => setActiveStory(story)}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div
                    className={cn(
                      "relative p-0.5 rounded-full transition group-hover:scale-105",
                      isMainAdmin
                        ? "bg-gradient-to-tr from-amber-400 via-[#0066FF] to-sky-300"
                        : branding.christmas_mode
                        ? "alv-story-ring-christmas"
                        : "alv-story-ring"
                    )}
                  >
                    <div className="h-16 w-16 rounded-full bg-[#090B10] p-0.5 overflow-hidden flex items-center justify-center">
                      {story.author.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={story.author.avatar_url}
                          alt={story.author.display_name}
                          className="h-full w-full rounded-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-black text-sky-300">
                          {story.author.display_name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    {isMainAdmin && (
                      <span className="absolute -bottom-1 right-0 rounded-full bg-amber-400 p-0.5 text-slate-950 shadow">
                        <Crown className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-slate-200 max-w-[74px] truncate">
                    {story.author.display_name}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Flujo de Publicaciones (Timeline Estilo Instagram) */}
      {loading ? (
        <div className="py-16 text-center text-sky-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      ) : posts.length === 0 ? (
        <div className="alv-card rounded-2xl p-12 text-center text-xs text-slate-400">
          Aún no hay publicaciones aprobadas en el Feed. ¡Sé el primero en compartir!
        </div>
      ) : (
        <div className="space-y-6">
          {posts.map((post) => {
            const isAdminAuthor =
              post.author.role === "admin_principal" || post.author.role === "admin_secundario";
            return (
              <article key={post.id} className="alv-card rounded-2xl overflow-hidden">
                {/* Header del Post */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-full bg-[#0D1117] border border-sky-500/40 flex items-center justify-center overflow-hidden text-xs font-bold text-sky-300">
                      {post.author.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.author.avatar_url}
                          alt={post.author.display_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        post.author.display_name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-white">
                          {post.author.nickname
                            ? `@${post.author.nickname}`
                            : post.author.display_name}
                        </span>
                        {isAdminAuthor && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                            <Shield className="h-2.5 w-2.5" /> STAFF
                          </span>
                        )}
                        {post.kind === "order_success" && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Orden Exitosa
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {formatRelativeTime(post.created_at)}
                      </p>
                    </div>
                  </div>

                  {(canModerate || profile?.id === post.author.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                      title="Eliminar publicación"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Imagen */}
                {post.image_url && (
                  <div className="bg-[#090B10] max-h-[520px] flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.image_url}
                      alt="Publicación"
                      className="w-full max-h-[520px] object-contain"
                    />
                  </div>
                )}

                {/* Acciones y Contenido (texto escapado nativamente por React contra XSS) */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => toggleLike(post.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-xs font-bold transition",
                        post.liked_by_me ? "text-rose-400" : "text-slate-300 hover:text-white"
                      )}
                    >
                      <Heart
                        className={cn("h-5 w-5", post.liked_by_me && "fill-rose-500 text-rose-500")}
                      />
                      <span>{post.likes_count} Me gusta</span>
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400">
                      <MessageCircle className="h-5 w-5" /> {post.comments_count} Comentarios
                    </span>
                  </div>

                  {post.caption && (
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                      <strong className="text-white mr-1.5">
                        {post.author.nickname
                          ? `@${post.author.nickname}`
                          : post.author.display_name}
                      </strong>
                      {post.caption}
                    </p>
                  )}

                  {/* Comentarios */}
                  {post.comments.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800/70 max-h-40 overflow-y-auto">
                      {post.comments.map((c) => (
                        <div key={c.id} className="text-xs text-slate-300">
                          <strong className="text-sky-300 mr-1.5">
                            {c.author.nickname ? `@${c.author.nickname}` : c.author.display_name}:
                          </strong>
                          <span>{c.body}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Formulario de comentario */}
                  <form
                    onSubmit={(e) => submitComment(e, post.id)}
                    className="flex items-center gap-2 pt-2 border-t border-slate-800/70"
                  >
                    <input
                      type="text"
                      maxLength={1000}
                      value={commentDrafts[post.id] || ""}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder="Añade un comentario..."
                      className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!(commentDrafts[post.id] || "").trim()}
                      className="text-sky-400 hover:text-sky-300 disabled:opacity-30"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Visor de Historia */}
      <Modal
        open={Boolean(activeStory)}
        onClose={() => setActiveStory(null)}
        title={activeStory ? `Historia de ${activeStory.author.display_name}` : ""}
        maxWidthClass="max-w-md"
      >
        {activeStory && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeStory.media_url}
                alt="Historia"
                className="w-full max-h-[65vh] object-contain"
              />
            </div>
            {activeStory.caption && (
              <p className="text-xs text-slate-200 text-center">{activeStory.caption}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Crear Publicación */}
      <Modal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        title="Crear Publicación en la Comunidad"
        subtitle="Máximo 250 palabras · Requiere aprobación previa del Administrador"
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <ImageInput
            label="Imagen"
            bucket="public"
            folder="feed"
            allowSvg={false}
            value={postImage}
            onChange={setPostImage}
          />
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300 font-semibold">Descripción</span>
              <span className="text-slate-400">{countWords(postCaption)} / 250 palabras</span>
            </div>
            <textarea
              rows={4}
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
              className="w-full rounded-xl bg-[#0D1117] border border-slate-800 p-3 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={submittingPost || countWords(postCaption) > 250}
            className="w-full rounded-xl alv-glow-btn py-3 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {submittingPost ? "Enviando..." : "Publicar"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
