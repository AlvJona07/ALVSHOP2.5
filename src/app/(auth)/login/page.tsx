"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { useApp } from "@/components/providers/AppProvider";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUserState, branding } = useApp();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [loading, setLoading] = useState(false);

  const onToken = useCallback((token: string) => setTurnstileToken(token), []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Completa tu correo/nickname y contraseña.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Credenciales inválidas.");
        return;
      }

      await refreshUserState();
      toast.success("¡Bienvenido de nuevo a ALV SHOP!");
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      toast.error("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-[#090B10]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center justify-center gap-2">
            {branding.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={branding.logo_url}
                alt={branding.store_name}
                className="h-14 w-14 rounded-2xl object-contain shadow-lg"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl alv-glow-btn font-black text-white">
                ALV
              </span>
            )}
          </Link>
          <h1 className="text-2xl font-black text-white">Iniciar Sesión en {branding.store_name}</h1>
          <p className="text-xs text-slate-400">
            Ingresa con tu correo electrónico o tu Nickname de la comunidad
          </p>
        </div>

        <form onSubmit={handleSubmit} className="alv-card rounded-2xl p-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-300">
              Correo electrónico o Nickname
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="correo@ejemplo.com o tu_nickname"
              className="mt-1.5 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300">Contraseña</label>
            <div className="relative mt-1.5">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-3.5 pr-10 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label="Mostrar u ocultar contraseña"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {/* Flujo directo a Soporte con motivo preestablecido "Olvido clave" */}
            <div className="mt-2 flex justify-end">
              <Link
                href="/soporte?motivo=Olvido+clave"
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 transition"
              >
                <KeyRound className="h-3.5 w-3.5" /> ¿Olvidé mi contraseña?
              </Link>
            </div>
          </div>

          <TurnstileWidget onToken={onToken} action="login" />

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl alv-glow-btn py-3 text-sm font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            Iniciar Sesión
          </button>

          <div className="pt-2 border-t border-slate-800 text-center text-xs text-slate-400">
            ¿Aún no tienes cuenta?{" "}
            <Link href="/registro" className="font-bold text-sky-400 hover:text-sky-300">
              Regístrate gratis aquí
            </Link>
          </div>
        </form>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-500" /> Protegido con Cloudflare Turnstile y sesión segura HttpOnly
        </p>
      </div>
    </div>
  );
}
