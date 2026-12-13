"use client";

import React, { useState } from "react";
import { Upload, Link as LinkIcon, Loader2, CheckCircle2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ImageInputProps {
  label?: string;
  value: string;
  onChange: (urlOrPath: string) => void;
  bucket?: "public" | "private";
  folder?: string;
  allowSvg?: boolean;
  allowExternalUrl?: boolean;
  helperText?: string;
  className?: string;
}

export function ImageInput({
  label = "Imagen",
  value,
  onChange,
  bucket = "public",
  folder = "general",
  allowSvg = true,
  allowExternalUrl = true,
  helperText,
  className,
}: ImageInputProps) {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [urlDraft, setUrlDraft] = useState(value?.startsWith("http") ? value : "");
  const [uploading, setUploading] = useState(false);

  const accept = allowSvg && bucket === "public"
    ? "image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
    : "image/png,image/jpeg,.png,.jpg,.jpeg";

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("El archivo supera el límite máximo de 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("bucket", bucket);
      fd.append("folder", folder);

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al subir imagen");

      onChange(bucket === "public" ? data.publicUrl : data.path);
      toast.success("Imagen procesada y subida correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al subir archivo");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function applyExternalUrl() {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onChange("");
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      toast.error("Solo se permiten enlaces seguros con protocolo https:// o http://");
      return;
    }
    onChange(trimmed);
    toast.success("Enlace externo aplicado.");
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          {label}
        </label>
        {allowExternalUrl && bucket === "public" && (
          <div className="inline-flex rounded-lg bg-[#0D1117] p-0.5 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setMode("upload")}
              className={cn(
                "px-2.5 py-1 rounded-md flex items-center gap-1 transition",
                mode === "upload" ? "bg-[#0066FF] text-white" : "text-slate-400 hover:text-white"
              )}
            >
              <Upload className="h-3 w-3" /> Subir archivo
            </button>
            <button
              type="button"
              onClick={() => setMode("url")}
              className={cn(
                "px-2.5 py-1 rounded-md flex items-center gap-1 transition",
                mode === "url" ? "bg-[#0066FF] text-white" : "text-slate-400 hover:text-white"
              )}
            >
              <LinkIcon className="h-3 w-3" /> URL externa
            </button>
          </div>
        )}
      </div>

      {mode === "upload" || !allowExternalUrl || bucket === "private" ? (
        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-sky-500/35 bg-[#0D1117]/80 px-4 py-5 cursor-pointer hover:border-sky-400 hover:bg-[#111827]/90 transition">
          {uploading ? (
            <div className="flex items-center gap-2 text-sky-400 text-sm">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Limpiando metadatos EXIF y subiendo...</span>
            </div>
          ) : (
            <>
              <Upload className="h-6 w-6 text-sky-400" />
              <span className="text-xs text-slate-300 text-center">
                Haz clic para seleccionar{" "}
                <strong className="text-sky-400">
                  {allowSvg && bucket === "public" ? "PNG, JPG o SVG" : "PNG o JPG"}
                </strong>{" "}
                (máx. 5 MB)
              </span>
            </>
          )}
          <input
            type="file"
            accept={accept}
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
        </label>
      ) : (
        <div className="flex gap-2">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://ejemplo.com/imagen.png"
            className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2 text-sm text-white focus:border-[#0066FF] focus:outline-none"
          />
          <button
            type="button"
            onClick={applyExternalUrl}
            className="rounded-xl bg-[#0066FF] hover:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition"
          >
            Aplicar
          </button>
        </div>
      )}

      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}

      {value && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1117] border border-slate-800 p-2.5">
          <div className="flex items-center gap-3 min-w-0">
            {bucket === "public" && /^https?:\/\//i.test(value) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value}
                alt="Vista previa"
                className="h-11 w-11 rounded-lg object-cover border border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              </div>
            )}
            <span className="text-xs text-slate-300 truncate">
              {bucket === "private" ? `Comprobante seguro adjunto (${value.split("/").pop()})` : value}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange("");
              setUrlDraft("");
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0"
            title="Quitar imagen"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
