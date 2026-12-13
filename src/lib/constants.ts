import Decimal from "decimal.js";

Decimal.set({ precision: 28 });

export type UserRole = "admin_principal" | "admin_secundario" | "user";

export type CustomerRank =
  | "cliente_g4"
  | "cliente_g3"
  | "cliente_g2"
  | "cliente_g1"
  | "cliente_especial"
  | "revendedor_g4"
  | "revendedor_g3"
  | "revendedor_g2"
  | "revendedor_g1"
  | "revendedor_especial";

export type OrderStatus = "new" | "processing" | "completed" | "rejected";
export type PaymentKind = "wallet" | "binance_pay" | "manual";
export type CatalogLevel = "category" | "subcategory" | "product" | "subproduct";
export type FieldType = "email" | "password" | "player_id" | "text" | "custom";
export type FieldValidation = "numbers" | "letters" | "alphanumeric" | "email" | "any";

export const CUSTOMER_RANKS: {
  value: CustomerRank;
  label: string;
  group: "Cliente" | "Revendedor";
  badgeClass: string;
}[] = [
  { value: "cliente_g4", label: "Cliente Grado 4", group: "Cliente", badgeClass: "bg-slate-800/80 text-slate-200 border-slate-600/50" },
  { value: "cliente_g3", label: "Cliente Grado 3", group: "Cliente", badgeClass: "bg-sky-950/80 text-sky-300 border-sky-500/40" },
  { value: "cliente_g2", label: "Cliente Grado 2", group: "Cliente", badgeClass: "bg-blue-950/80 text-blue-300 border-blue-500/40" },
  { value: "cliente_g1", label: "Cliente Grado 1", group: "Cliente", badgeClass: "bg-indigo-950/80 text-indigo-300 border-indigo-500/50" },
  { value: "cliente_especial", label: "Cliente Especial", group: "Cliente", badgeClass: "bg-cyan-950/90 text-cyan-200 border-cyan-400/60" },
  { value: "revendedor_g4", label: "Revendedor Grado 4", group: "Revendedor", badgeClass: "bg-emerald-950/80 text-emerald-300 border-emerald-500/40" },
  { value: "revendedor_g3", label: "Revendedor Grado 3", group: "Revendedor", badgeClass: "bg-teal-950/80 text-teal-200 border-teal-400/50" },
  { value: "revendedor_g2", label: "Revendedor Grado 2", group: "Revendedor", badgeClass: "bg-violet-950/80 text-violet-200 border-violet-400/50" },
  { value: "revendedor_g1", label: "Revendedor Grado 1", group: "Revendedor", badgeClass: "bg-fuchsia-950/80 text-fuchsia-200 border-fuchsia-400/50" },
  { value: "revendedor_especial", label: "Revendedor Especial", group: "Revendedor", badgeClass: "bg-amber-950/90 text-amber-200 border-amber-400/60" },
];

export const RANK_MAP = Object.fromEntries(
  CUSTOMER_RANKS.map((r) => [r.value, r])
) as Record<CustomerRank, (typeof CUSTOMER_RANKS)[number]>;

export const ADMIN_PERMISSIONS = [
  { key: "dashboard", label: "5.1 Dashboard y Analítica" },
  { key: "orders", label: "5.2 Gestor de Pedidos" },
  { key: "wallet", label: "5.3 Gestión y Verificación de Saldo" },
  { key: "users", label: "5.4 Usuarios y Roles" },
  { key: "catalog", label: "5.5 Catálogo Multinivel" },
  { key: "stock", label: "5.6 Stock Streaming" },
  { key: "finance", label: "5.7 Monedas y Métodos de Pago" },
  { key: "branding", label: "5.8 Branding y Modo Navideño" },
  { key: "coupons", label: "5.9 Cupones y Códigos de Rango" },
  { key: "support", label: "5.10 Soporte (WhatsApp Web)" },
  { key: "feed", label: "5.11 Moderación del Feed e Historias" },
  { key: "social", label: "5.12 Redes Sociales Oficiales" },
  { key: "integrations", label: "5.13 Integraciones y APIs" },
  { key: "payment_links", label: "5.14 Pool Links de Pago" },
  { key: "notifications", label: "5.15 Notificaciones Push" },
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]["key"];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; description: string }
> = {
  new: {
    label: "Pedido Nuevo",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-400/40",
    description: "Pendiente por verificación de pago",
  },
  processing: {
    label: "Procesando",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/40",
    description: "Pago confirmado, entrega en curso",
  },
  completed: {
    label: "Finalizado",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40",
    description: "Entregado exitosamente",
  },
  rejected: {
    label: "Rechazado",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-400/40",
    description: "Pago no acreditado o denegado",
  },
};

export const WALLET_TX_LABELS: Record<
  string,
  { label: string; positive: boolean }
> = {
  topup_binance: { label: "Recarga Binance Pay", positive: true },
  topup_manual: { label: "Recarga Manual", positive: true },
  purchase: { label: "Compra en Tienda", positive: false },
  refund: { label: "Reembolso", positive: true },
  admin_adjust: { label: "Ajuste Admin", positive: true },
};

export const COUNTRIES = [
  { code: "VE", name: "Venezuela", dial: "+58", flag: "🇻🇪", defaultCurrency: "USDT" },
  { code: "MX", name: "México", dial: "+52", flag: "🇲🇽", defaultCurrency: "USDT" },
  { code: "CO", name: "Colombia", dial: "+57", flag: "🇨🇴", defaultCurrency: "USDT" },
  { code: "GT", name: "Guatemala", dial: "+502", flag: "🇬🇹", defaultCurrency: "USDT" },
  { code: "US", name: "Estados Unidos", dial: "+1", flag: "🇺🇸", defaultCurrency: "USDT" },
  { code: "PE", name: "Perú", dial: "+51", flag: "🇵🇪", defaultCurrency: "USDT" },
  { code: "CL", name: "Chile", dial: "+56", flag: "🇨🇱", defaultCurrency: "USDT" },
  { code: "AR", name: "Argentina", dial: "+54", flag: "🇦🇷", defaultCurrency: "USDT" },
  { code: "EC", name: "Ecuador", dial: "+593", flag: "🇪🇨", defaultCurrency: "USDT" },
  { code: "PA", name: "Panamá", dial: "+507", flag: "🇵🇦", defaultCurrency: "USDT" },
  { code: "DO", name: "Rep. Dominicana", dial: "+1", flag: "🇩🇴", defaultCurrency: "USDT" },
  { code: "ES", name: "España", dial: "+34", flag: "🇪🇸", defaultCurrency: "USDT" },
] as const;

export function getCountryMeta(code?: string | null) {
  if (!code) return null;
  return COUNTRIES.find((c) => c.code === code.toUpperCase()) ?? null;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  rate_to_usd: string | number;
  decimals: number;
}

/**
 * Convierte USD -> moneda local con redondeo hacia arriba (cobros / precios)
 * usando Decimal.js (cero errores de punto flotante).
 */
export function usdToLocalCharge(
  usdAmount: string | number,
  currency: Pick<CurrencyInfo, "rate_to_usd" | "decimals">
): string {
  const usd = new Decimal(usdAmount || 0);
  const rate = new Decimal(currency.rate_to_usd || 1);
  return usd.mul(rate).toDecimalPlaces(currency.decimals, Decimal.ROUND_UP).toFixed(currency.decimals);
}

/**
 * Convierte moneda local -> USD con redondeo hacia abajo (recargas / reembolsos)
 * a favor de la plataforma.
 */
export function localToUsdCredit(
  localAmount: string | number,
  rateToUsd: string | number
): string {
  const loc = new Decimal(localAmount || 0);
  const rate = new Decimal(rateToUsd || 1);
  if (rate.lte(0)) return "0.0000";
  return loc.div(rate).toDecimalPlaces(4, Decimal.ROUND_DOWN).toFixed(4);
}

/**
 * Monto mínimo exacto en moneda local equivalente a >= 1.00 USD.
 */
export function minTopupLocal(currency: Pick<CurrencyInfo, "rate_to_usd" | "decimals">): string {
  return usdToLocalCharge("1.00", currency);
}

export function formatMoney(
  usdAmount: string | number,
  currency?: CurrencyInfo | null
): string {
  if (!currency || currency.code === "USDT") {
    const val = new Decimal(usdAmount || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    return `$${val} USDT`;
  }
  if (currency.code === "USD") {
    const val = new Decimal(usdAmount || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    return `$${val} USD`;
  }
  const converted = usdToLocalCharge(usdAmount, currency);
  return `${currency.symbol}${converted} ${currency.code}`;
}

export const BINANCE_ERROR_MESSAGES = {
  UNREADABLE_RECEIPT:
    "No pudimos leer los datos con claridad. Por favor, sube una captura más nítida o ingresa el Transaction ID a mano.",
  NOT_YET_REFLECTED:
    "Tu pago aún no figura en el sistema. Binance Pay suele demorar unos instantes. Intentando nuevamente en 10 segundos...",
  AMOUNT_MISMATCH: (expected: string, detected: string) =>
    `Monto insuficiente. Tu orden exige ${expected} USDT y se detectó una transferencia por ${detected} USDT. Contacta con soporte.`,
  ALREADY_REDEEMED:
    "Este identificador de transacción ya fue validado y utilizado previamente. Operación denegada.",
  INVALID_FORMAT:
    "El Transaction ID ingresado no cumple con el formato estándar de Binance Pay. Revisa el código e intenta de nuevo.",
} as const;
