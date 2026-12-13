export async function verifyTurnstileToken(
  token?: string | null,
  remoteIp?: string
): Promise<boolean> {
  const secret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
  if (!secret) return true;

  // Respaldo de desarrollo local cuando el widget offline usa clave de prueba
  if (
    process.env.NODE_ENV !== "production" &&
    (token === "dev-fallback-token" || secret.startsWith("1x00000000"))
  ) {
    if (!token) return true;
  }

  if (!token) return false;

  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token);
    if (remoteIp) form.set("remoteip", remoteIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return process.env.NODE_ENV !== "production";
  }
}
