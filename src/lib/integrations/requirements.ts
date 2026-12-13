import type { FieldType, FieldValidation } from "@/lib/constants";

export interface SuggestedCustomerField {
  label: string;
  field_key: string;
  field_type: FieldType;
  validation: FieldValidation;
  is_required: boolean;
  max_length: number;
  placeholder: string;
  use_player_validator: boolean;
}

export interface ApiOrderRequirements {
  providerLabel: string;
  requiresCustomerInput: boolean;
  summaryBadges: string[];
  notes: string[];
  suggestedFields: SuggestedCustomerField[];
}

export function getProviderLabel(provider?: string | null): string {
  if (provider === "hexz") return "Hexz Recargas";
  if (provider === "recargas_america") return "RecargasAmérica";
  if (provider === "rels_store") return "Rels Store FF";
  return provider || "API Externa";
}

interface HexzTargetSchemaItem {
  key?: string;
  label?: string;
  type?: string;
  format?: string;
  min_length?: number;
  max_length?: number;
  options?: Array<string | { value?: string; label?: string }>;
}

interface RelsCampoItem {
  nombre?: string;
  etiqueta?: string;
}

/**
 * Analiza los metadatos de un producto de Hexz, RecargasAmérica o Rels Store
 * para explicar exactamente qué datos necesita pedirle al comprador y autogenerar
 * los campos del formulario en Catálogo.
 */
export function describeApiOrderRequirements(
  provider: string | null | undefined,
  section: string | null | undefined,
  meta: Record<string, unknown> | null | undefined
): ApiOrderRequirements {
  const m = meta || {};
  const sec = (section || "").toLowerCase();
  const providerLabel = getProviderLabel(provider);
  const summaryBadges: string[] = [];
  const notes: string[] = [];
  const suggestedFields: SuggestedCustomerField[] = [];

  // ------------------------------------------------------------------
  // 1. HEXZ RECARGAS
  // ------------------------------------------------------------------
  if (provider === "hexz") {
    const requiresTarget = Boolean(m.requires_target);
    const region = typeof m.region === "string" ? m.region : null;
    const familyName = typeof m.family_name === "string" ? m.family_name : null;
    const acceptsGiftMsg = Boolean(m.accepts_gift_message);
    const minQty = typeof m.min_quantity === "number" ? m.min_quantity : 1;
    const maxQty = typeof m.max_quantity === "number" ? m.max_quantity : 1;
    const schema = Array.isArray(m.target_schema)
      ? (m.target_schema as HexzTargetSchemaItem[])
      : [];
    const targetFields = Array.isArray(m.target_fields)
      ? (m.target_fields as string[])
      : [];

    if (region) summaryBadges.push(`Región: ${region}`);

    if (schema.length > 0) {
      for (const item of schema) {
        const key = String(item.key || "player_id").trim();
        const label = String(item.label || key).trim();
        const fmt = String(item.format || "").toLowerCase();
        const isDigits = fmt === "digits" || fmt === "numeric" || fmt === "number";
        const isEmail = fmt === "email" || key.includes("email") || key.includes("correo");
        const maxLen = Math.min(Math.max(Number(item.max_length || 40), 6), 100);
        const minLen = Number(item.min_length || 0);

        const optsText = Array.isArray(item.options) && item.options.length > 0
          ? item.options
              .slice(0, 6)
              .map((o) => (typeof o === "string" ? o : o.label || o.value || ""))
              .filter(Boolean)
              .join(", ")
          : "";

        const detail = [
          isDigits ? "solo números" : item.type === "select" ? "selector" : "texto",
          minLen && maxLen ? `${minLen}-${maxLen} car.` : "",
        ]
          .filter(Boolean)
          .join(" · ");

        summaryBadges.push(`Pide: ${label}${detail ? ` (${detail})` : ""}`);
        if (optsText) {
          notes.push(`Opciones válidas para "${label}": ${optsText}${item.options && item.options.length > 6 ? "…" : ""}`);
        }

        suggestedFields.push({
          label,
          field_key: key.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
          field_type: isEmail ? "email" : key.includes("id") ? "player_id" : "custom",
          validation: isEmail ? "email" : isDigits ? "numbers" : "any",
          is_required: true,
          max_length: maxLen,
          placeholder: optsText
            ? `Opciones: ${optsText}`
            : key === "player_id" && familyName?.toLowerCase().includes("roblox")
            ? "Ej: @tu_usuario"
            : isDigits
            ? "Ej: 123456789"
            : `Ingresa ${label}`,
          use_player_validator: key === "player_id" || key === "uid" || key === "user_id",
        });
      }
    } else if (requiresTarget && targetFields.length > 0) {
      for (const rawKey of targetFields) {
        const key = String(rawKey).trim();
        const isUid = key.toLowerCase().includes("id") || key.toLowerCase().includes("uid");
        summaryBadges.push(`Pide: ${key}`);
        suggestedFields.push({
          label: isUid ? "ID de Jugador" : key,
          field_key: key.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
          field_type: isUid ? "player_id" : "custom",
          validation: isUid ? "numbers" : "any",
          is_required: true,
          max_length: 40,
          placeholder: isUid ? "Ej: 123456789" : `Ingresa ${key}`,
          use_player_validator: isUid,
        });
      }
    } else if (!requiresTarget) {
      summaryBadges.push("No requiere datos del cliente (PIN / Gift Card)");
      notes.push("Hexz entrega un código/PIN en GET /orders/{id}/codes (sin pedir ID al cliente).");
    }

    if (acceptsGiftMsg) {
      summaryBadges.push("Admite nota de regalo (opcional)");
      suggestedFields.push({
        label: "Mensaje de regalo (opcional)",
        field_key: "gift_message",
        field_type: "custom",
        validation: "alphanumeric",
        is_required: false,
        max_length: 100,
        placeholder: "Mensaje corto sin emojis (opcional)",
        use_player_validator: false,
      });
    }

    if (sec === "evo") {
      notes.push("Artículo EVO Free Fire: solo cuentas Región Sur (SAC) y Latam Norte (US). Cuentas NA no elegibles.");
    }
    if (minQty > 1 || maxQty > 1) {
      notes.push(`Rango de cantidad permitido por Hexz: mín ${minQty} · máx ${maxQty}.`);
    }

    return {
      providerLabel,
      requiresCustomerInput: suggestedFields.some((f) => f.is_required),
      summaryBadges,
      notes,
      suggestedFields,
    };
  }

  // ------------------------------------------------------------------
  // 2. RECARGAS AMÉRICA
  // ------------------------------------------------------------------
  if (provider === "recargas_america") {
    const requiredFields = Array.isArray(m.required_fields)
      ? (m.required_fields as string[])
      : [];
    const fieldOptions =
      m.field_options && typeof m.field_options === "object"
        ? (m.field_options as Record<string, unknown>)
        : {};
    const productType = String(m.type || sec || "recharge").toLowerCase();

    if (requiredFields.length > 0) {
      for (const rawKey of requiredFields) {
        const key = String(rawKey).trim();
        const lower = key.toLowerCase();
        const isUid = lower.includes("id") || lower.includes("uid") || lower.includes("player");
        const isEmail = lower.includes("email") || lower.includes("correo");
        const isServer = lower.includes("server") || lower.includes("zone") || lower.includes("servidor");
        const rawOpts = fieldOptions[key];
        const optsList = Array.isArray(rawOpts)
          ? rawOpts.slice(0, 6).map(String).join(", ")
          : "";

        const label = isUid
          ? "ID de Jugador"
          : isServer
          ? "Servidor / Zona"
          : isEmail
          ? "Correo Electrónico"
          : key;

        summaryBadges.push(`Pide: ${label} (${key})`);
        if (optsList) {
          notes.push(`Valores permitidos para "${key}": ${optsList}`);
        }

        suggestedFields.push({
          label,
          field_key: lower.replace(/[^a-z0-9_]/g, "_"),
          field_type: isEmail ? "email" : isUid ? "player_id" : "custom",
          validation: isEmail ? "email" : isUid ? "numbers" : "alphanumeric",
          is_required: true,
          max_length: isEmail ? 80 : 40,
          placeholder: optsList ? `Opciones: ${optsList}` : isUid ? "Ej: 123456789" : `Ingresa ${label}`,
          use_player_validator: isUid && !isServer,
        });
      }
    } else if (productType === "pin") {
      summaryBadges.push("API entrega PIN (sin datos obligatorios)");
      summaryBadges.push("Opcional: pedir ID de Jugador si canjeas por bot");
      notes.push(
        "RecargasAmérica entrega un PIN en la bóveda privada (invisible al cliente). Si tu bot lo canjeará en Free Fire, deja activado «ID de Jugador»."
      );
      suggestedFields.push({
        label: "ID de Jugador",
        field_key: "player_id",
        field_type: "player_id",
        validation: "numbers",
        is_required: true,
        max_length: 20,
        placeholder: "Ej: 123456789",
        use_player_validator: true,
      });
    } else {
      summaryBadges.push("Sin campos declarados por el proveedor");
    }

    return {
      providerLabel,
      requiresCustomerInput: suggestedFields.some((f) => f.is_required),
      summaryBadges,
      notes,
      suggestedFields,
    };
  }

  // ------------------------------------------------------------------
  // 3. RELS STORE (Cajas, Pases y Fragmentos FF)
  // ------------------------------------------------------------------
  if (provider === "rels_store") {
    const campos = Array.isArray(m.campos) ? (m.campos as RelsCampoItem[]) : [];
    const minLevel =
      typeof m.nivelMinimoCuenta === "number" ? m.nivelMinimoCuenta : null;
    const regiones = Array.isArray(m.regiones) ? (m.regiones as string[]) : [];

    if (campos.length > 0) {
      for (const c of campos) {
        const key = String(c.nombre || "idJugador").trim();
        const label = String(c.etiqueta || "ID de Jugador").trim();
        const isUid =
          key.toLowerCase().includes("id") || label.toLowerCase().includes("id");
        summaryBadges.push(`Pide: ${label}`);
        suggestedFields.push({
          label,
          field_key: isUid ? "player_id" : key.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
          field_type: isUid ? "player_id" : "custom",
          validation: isUid ? "numbers" : "any",
          is_required: true,
          max_length: 20,
          placeholder: isUid ? "Ej: 123456789" : `Ingresa ${label}`,
          use_player_validator: isUid,
        });
      }
    } else {
      summaryBadges.push("Pide: ID de Jugador Free Fire");
      suggestedFields.push({
        label: "ID de Jugador",
        field_key: "player_id",
        field_type: "player_id",
        validation: "numbers",
        is_required: true,
        max_length: 20,
        placeholder: "Ej: 123456789",
        use_player_validator: true,
      });
    }

    if (minLevel) {
      summaryBadges.push(`Nivel mín. cuenta: ${minLevel}`);
      notes.push(`Rels Store exige cuenta Free Fire nivel ${minLevel} o superior.`);
    }
    if (regiones.length > 0) {
      summaryBadges.push(`Regiones: ${regiones.join(", ")}`);
    } else {
      summaryBadges.push("Regiones: Sur (SAC) y Latam Norte (US)");
    }

    if (sec === "fragmentos" || sec === "cajas" || sec === "pases") {
      notes.push("Admite mensaje de regalo opcional (solo letras, números y espacios, máx. 90 car.).");
    }

    return {
      providerLabel,
      requiresCustomerInput: true,
      summaryBadges,
      notes,
      suggestedFields,
    };
  }

  return {
    providerLabel,
    requiresCustomerInput: false,
    summaryBadges: ["Configuración manual de campos"],
    notes: [],
    suggestedFields: [],
  };
}
