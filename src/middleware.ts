import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { csrfForbiddenResponse, verifyCsrfOrigin } from "@/lib/security/csrf";

/**
 * Consulta Edge-nativa (sin dependencias Node.js) al Kill-Switch en Upstash Redis REST.
 */
async function isUserBlockedEdge(userId: string): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return false;
  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(`user_status:${userId}`)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { result?: string | { status?: string } | null };
    if (!data.result) return false;
    const parsed =
      typeof data.result === "string"
        ? (JSON.parse(data.result) as { status?: string })
        : data.result;
    return parsed?.status === "suspended";
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Protección CSRF + CORS estricto en todas las rutas API mutadoras
  if (pathname.startsWith("/api/")) {
    if (!verifyCsrfOrigin(request)) {
      return csrfForbiddenResponse();
    }
  }

  let supabaseResponse = NextResponse.next({ request });
  const isProd = process.env.NODE_ENV === "production";

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: isProd,
              path: "/",
            })
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 2. Kill-Switch en tiempo real (Upstash Redis REST — 100% Edge-nativo)
  if (user && (await isUserBlockedEdge(user.id))) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Sesión revocada por administración." },
        { status: 403 }
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("revoked", "1");
    return NextResponse.redirect(loginUrl);
  }

  // 3. Guardia de navegación sobre /admin
  if (pathname.startsWith("/admin") && (!user || user.is_anonymous)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // 4. Cabecera CORS cerrada al propio origen
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  supabaseResponse.headers.set("Access-Control-Allow-Origin", appOrigin);
  supabaseResponse.headers.set("Access-Control-Allow-Credentials", "true");
  supabaseResponse.headers.set("Vary", "Origin");

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
