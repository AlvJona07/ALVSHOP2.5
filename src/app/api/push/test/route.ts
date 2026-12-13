import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/security/auth-guard";
import { isVapidConfigured, sendPushToUser } from "@/lib/push/webpush";

export async function POST() {
  const { user } = await getAuthenticatedContext();
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión primero." }, { status: 401 });
  }

  if (!isVapidConfigured()) {
    return NextResponse.json(
      { error: "Las llaves VAPID no están configuradas en el servidor (Vercel)." },
      { status: 500 }
    );
  }

  const result = await sendPushToUser(user.id, {
    title: "ALV SHOP · Notificación Activa",
    body: "¡Perfecto! Así recibirás respuestas de soporte y actualizaciones de tus pedidos estilo WhatsApp.",
    url: "/notificaciones",
    tag: `test-${Date.now()}`,
  });

  if (result.total === 0) {
    return NextResponse.json(
      { error: "Este dispositivo aún no está suscrito. Presiona primero 'Activar Notificaciones'." },
      { status: 400 }
    );
  }

  if (result.sent === 0) {
    return NextResponse.json(
      { error: "La suscripción expiró o fue rechazada por el navegador. Vuelve a activar notificaciones." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, ...result });
}
