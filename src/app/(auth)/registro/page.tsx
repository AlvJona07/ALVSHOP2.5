"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { COUNTRIES } from "@/lib/constants";
import { useApp } from "@/components/providers/AppProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUserState, setCurrencyCode, branding } = useApp();

  // Campos obligatorios
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsappDial, setWhatsappDial] = useState("+58");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Campos opcionales
  const [country, setCountry] = useState("");
  const [nickname, setNickname] = useState("");
  const [age, setAge] = useState("");

  const [turnstileToken, setTurnstileToken] = useState("");
  const [loading, setLoading] = useState(false);

  const onToken = useCallback((token: string) => setTurnstileToken(token), []);

  const passwordsMatch = password.length >= 8 && password === confirmPassword;
  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  function handleCountrySelect(code: string) {
    setCountry(code);
    const meta = COUNTRIES.find((c) => c.code === code);
    if (meta) {
      setWhatsappDial(meta.dial);
      setCurrencyCode(meta.defaultCurrency);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }
    if (nickname.trim() && !/^[A-Za-z0-9_.]{3,24}$/.test(nickname.trim())) {
      toast.error("El Nickname debe tener entre 3 y 24 caracteres (letras, números, _ o .).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          whatsappCountryCode: whatsappDial,
          whatsappNumber: whatsappNumber.replace(/[^0-9]/g, ""),
          password,
          country: country || null,
          nickname: nickname.trim() || null,
          age: age ? Number(age) : null,
          turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudo completar el registro.");
        return;
      }

      await refreshUserState();
      toast.success("¡Cuenta creada con éxito! Bienvenido a ALV SHOP.");
      router.push("/perfil");
      router.refresh();
    } catch {
      toast.error("Error de conexión al registrar la cuenta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#090B10]">
      <div className="w-full max-w-2xl space-y-6">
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
          <h1 className="text-2xl font-black text-white">Crear Cuenta en {branding.store_name}</h1>
          <p className="text-xs text-slate-400">
            Accede a billetera multimoneda, recargas instantáneas y comunidad exclusiva
          </p>
        </div>

        <form onSubmit={handleSubmit} className="alv-card rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Bloque 1: Datos Esenciales */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="text-sm font-bold text-sky-400 uppercase tracking-wider">
                1. Datos Esenciales de la Cuenta
              </h2>
              <span className="text-[11px] text-slate-400">Obligatorios</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">Nombre completo *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Pérez"
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">Correo electrónico *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300">WhatsApp de contacto *</label>
              <div className="mt-1 flex gap-2">
                <select
                  value={whatsappDial}
                  onChange={(e) => setWhatsappDial(e.target.value)}
                  aria-label="Código de país de WhatsApp"
                  className="w-32 rounded-xl bg-[#0D1117] border border-slate-800 px-2.5 py-2.5 text-xs font-semibold text-white focus:border-[#0066FF] focus:outline-none"
                >
                  {COUNTRIES.map((c) => (
                    <option key={`${c.code}-${c.dial}`} value={c.dial}>
                      {c.flag} {c.code} ({c.dial})
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  required
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder="4141234567"
                  maxLength={15}
                  className="flex-1 rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Contraseña * (mín. 8 caracteres)
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-3.5 pr-10 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">Repetir contraseña *</label>
                <div className="relative mt-1">
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl bg-[#0D1117] border border-slate-800 pl-3.5 pr-10 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordsMatch && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Las contraseñas coinciden
                  </p>
                )}
                {passwordMismatch && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                    <XCircle className="h-3.5 w-3.5" /> Las contraseñas no coinciden
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bloque 2: Datos Complementarios para la Experiencia Social */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="text-sm font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> 2. Experiencia Social y Preferencias
              </h2>
              <span className="text-[11px] text-slate-400">Opcionales</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">País</label>
                <select
                  value={country}
                  onChange={(e) => handleCountrySelect(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                >
                  <option value="">Seleccionar...</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-1">
                <label className="text-xs font-semibold text-slate-300">Nickname único</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="ej: gamer_pro07"
                  maxLength={24}
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">Edad</label>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Ej: 21"
                  className="mt-1 w-full rounded-xl bg-[#0D1117] border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-[#0066FF] focus:outline-none"
                />
              </div>
            </div>

            <p className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2 text-[11px] text-sky-200">
              Nota sobre Nickname: <strong>Requerido únicamente si deseas participar en la red social/comunidad</strong> (publicar en el Feed o comentar). Podrás configurarlo más adelante si ahora lo dejas vacío.
            </p>
          </div>

          <TurnstileWidget onToken={onToken} action="register" />

          <button
            type="submit"
            disabled={loading || passwordMismatch}
            className="w-full rounded-xl alv-glow-btn py-3.5 text-sm font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Crear Mi Cuenta Ahora
          </button>

          <div className="pt-2 border-t border-slate-800 text-center text-xs text-slate-400">
            ¿Ya tienes una cuenta registrada?{" "}
            <Link href="/login" className="font-bold text-sky-400 hover:text-sky-300">
              Inicia sesión aquí
            </Link>
          </div>
        </form>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-500" /> Verificación anti-bot sin fricción con Cloudflare Turnstile
        </p>
      </div>
    </div>
  );
}
