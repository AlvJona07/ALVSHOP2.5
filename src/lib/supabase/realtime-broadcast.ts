/**
 * Emite un evento broadcast a un canal privado de Supabase Realtime vía HTTP REST.
 * Ideal para Vercel Serverless (no requiere abrir ni mantener un WebSocket).
 */
export async function broadcastRealtimeEvent(
  topic: string,
  event: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;

  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic,
            event,
            payload,
            private: true,
          },
        ],
      }),
    });
  } catch {
    // El polling de respaldo en cliente garantiza sincronización aunque falle el broadcast
  }
}
