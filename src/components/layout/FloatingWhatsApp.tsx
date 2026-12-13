"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, MessageCircle, Snowflake, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

export function FloatingWhatsApp() {
  const { branding } = useApp();
  const [hidden, setHidden] = useState(false);
  const [minimizedSide, setMinimizedSide] = useState<"left" | "right" | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const offsetRef = useRef({ dx: 0, dy: 0 });

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("alv_wa_hidden") === "1") {
        setHidden(true);
      }
    } catch {
      // ignore
    }
  }, []);

  function dismissForSession(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    setHidden(true);
    try {
      window.sessionStorage.setItem("alv_wa_hidden", "1");
    } catch {
      // ignore
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    movedRef.current = false;
    const rect = e.currentTarget.getBoundingClientRect();
    offsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    movedRef.current = true;
    const x = Math.max(8, Math.min(window.innerWidth - 68, e.clientX - offsetRef.current.dx));
    const y = Math.max(72, Math.min(window.innerHeight - 68, e.clientY - offsetRef.current.dy));
    setPos({ x, y });
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (pos) {
      if (pos.x <= 18) {
        setMinimizedSide("left");
      } else if (pos.x >= window.innerWidth - 82) {
        setMinimizedSide("right");
      }
    }
  }

  if (hidden) return null;

  const cleanPhone = (branding.whatsapp_number || "").replace(/[^0-9]/g, "");
  const href = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(branding.whatsapp_message || "Hola ALV SHOP")}`
    : "/soporte";

  // Modo pestaña lateral minimizada
  if (minimizedSide) {
    return (
      <div
        style={{ top: pos ? `${pos.y}px` : "auto", bottom: pos ? "auto" : "24px" }}
        className={cn(
          "fixed z-40 flex items-center",
          minimizedSide === "right" ? "right-0" : "left-0"
        )}
      >
        <button
          type="button"
          onClick={() => setMinimizedSide(null)}
          title="Expandir botón de WhatsApp"
          className={cn(
            "flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-3 shadow-xl transition",
            minimizedSide === "right" ? "rounded-l-xl" : "rounded-r-xl"
          )}
        >
          {minimizedSide === "right" && <ChevronLeft className="h-4 w-4" />}
          <MessageCircle className="h-4 w-4" />
          {minimizedSide === "left" && <ChevronRight className="h-4 w-4" />}
        </button>
      </div>
    );
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { right: "20px", bottom: "20px" }
      }
      className="fixed z-40 select-none touch-none group"
    >
      {/* Controles rápidos: minimizar a pestaña o cerrar por sesión */}
      <div className="absolute -top-2 -right-2 flex items-center gap-1 opacity-90 group-hover:opacity-100 transition">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMinimizedSide(pos && pos.x < window.innerWidth / 2 ? "left" : "right");
          }}
          title="Minimizar al borde lateral"
          className="h-5 w-5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-[10px]"
        >
          _
        </button>
        <button
          type="button"
          onClick={dismissForSession}
          title="Ocultar durante esta sesión"
          className="h-5 w-5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:bg-rose-600 hover:text-white flex items-center justify-center"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <a
        href={href}
        target={cleanPhone ? "_blank" : undefined}
        rel={cleanPhone ? "noopener noreferrer" : undefined}
        onClick={(e) => {
          if (movedRef.current) {
            e.preventDefault();
            movedRef.current = false;
          }
        }}
        className={cn(
          "flex items-center gap-2.5 rounded-full px-4 py-3 text-white shadow-2xl transition cursor-grab active:cursor-grabbing",
          "bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110",
          branding.christmas_mode && "ring-2 ring-sky-200/70 shadow-sky-400/30"
        )}
      >
        <MessageCircle className="h-5 w-5 fill-white/20" />
        <span className="text-xs font-extrabold hidden sm:inline">WhatsApp</span>
        {branding.christmas_mode && (
          <Snowflake className="h-3.5 w-3.5 text-sky-100 animate-pulse" />
        )}
      </a>
    </div>
  );
}
