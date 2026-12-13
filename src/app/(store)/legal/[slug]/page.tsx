import React from "react";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";

const LEGAL_DOCS: Record<
  string,
  { title: string; updated: string; sections: { heading: string; body: string }[] }
> = {
  terminos: {
    title: "Términos y Condiciones de Uso",
    updated: "Diciembre 2026 · ALV SHOP v2.0",
    sections: [
      {
        heading: "1. Naturaleza del Servicio",
        body: "ALV SHOP es una plataforma de comercio electrónico dedicada a la comercialización de recargas de videojuegos, cuentas/perfiles de servicios de streaming digital y tarjetas de regalo. Al registrarse o realizar una orden, el usuario acepta íntegramente estos términos.",
      },
      {
        heading: "2. Exactitud de Datos del Comprador",
        body: "En recargas directas por ID de jugador o correo electrónico, es responsabilidad exclusiva del cliente verificar que el identificador ingresado sea exacto antes de confirmar la compra.",
      },
      {
        heading: "3. Billetera Interna y Recargas",
        body: "El monto mínimo obligatorio para cualquier solicitud de recarga de saldo es de $1.00 USD o su equivalente exacto en moneda local. Todo intento de reutilizar comprobantes o Transaction IDs de Binance Pay es rechazado y auditado automáticamente.",
      },
      {
        heading: "4. Comunidad y Moderación",
        body: "Las publicaciones enviadas por usuarios con Nickname configurado pasan por una cola de aprobación previa antes de hacerse públicas. La administración se reserva el derecho de eliminar contenido ofensivo o fraudulento.",
      },
    ],
  },
  privacidad: {
    title: "Términos y Política de Privacidad",
    updated: "Diciembre 2026 · ALV SHOP v2.0",
    sections: [
      {
        heading: "1. Protección de Datos y Sesiones",
        body: "ALV SHOP almacena las sesiones mediante cookies seguras HttpOnly y cifra en reposo todas las credenciales sensibles con el estándar AES-256-GCM. Nunca vendemos ni compartimos datos personales con terceros no autorizados.",
      },
      {
        heading: "2. Limpieza Automática de Metadatos EXIF",
        body: "Para proteger tu ubicación y privacidad, todas las fotografías subidas a tu perfil o a la comunidad son re-codificadas en nuestro servidor eliminando el 100% de los metadatos EXIF, GPS y XMP.",
      },
      {
        heading: "3. Aislamiento de Comprobantes de Pago",
        body: "Las capturas de comprobantes bancarios o de Binance Pay se alojan en un contenedor privado aislado, accesible únicamente por el titular y personal administrativo autorizado mediante enlaces firmados temporales.",
      },
    ],
  },
  reembolsos: {
    title: "Política de Reembolsos y Garantías",
    updated: "Diciembre 2026 · ALV SHOP v2.0",
    sections: [
      {
        heading: "1. Regla de Monto Neto Pagado",
        body: "Todo reembolso aprobado por falta de stock o incidencia técnica se acredita sobre el monto neto efectivamente pagado por el cliente (descontando cualquier cupón promocional aplicado en la orden).",
      },
      {
        heading: "2. Productos Digitales Irreversibles",
        body: "Una vez despachada una recarga directa a un UID de videojuego o canjeado un código PIN/Gift Card válido, la operación es irreversible y no admite devolución.",
      },
      {
        heading: "3. Garantía en Servicios de Streaming",
        body: "Las cuentas y perfiles del módulo Stock Streaming cuentan con soporte y reposición durante el período de vigencia adquirido, siempre que el cliente respete el perfil asignado y no altere credenciales maestras.",
      },
    ],
  },
};

export default async function LegalDocumentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = LEGAL_DOCS[slug];
  if (!doc) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
          <ShieldCheck className="h-4 w-4" /> Centro Legal Oficial
        </span>
        <h1 className="text-3xl font-black text-white">{doc.title}</h1>
        <p className="text-xs text-slate-400">Última actualización: {doc.updated}</p>
      </div>

      <div className="alv-card rounded-2xl p-6 sm:p-8 space-y-6">
        {doc.sections.map((sec) => (
          <div key={sec.heading} className="space-y-2">
            <h2 className="text-sm font-extrabold text-sky-300">{sec.heading}</h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{sec.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
