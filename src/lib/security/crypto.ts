import crypto from "node:crypto";

function getEncryptionKey(): Buffer {
  const hex = process.env.API_ENCRYPTION_SECRET || "";
  if (/^[0-9a-fA-F]{64}$/.test(hex)) {
    return Buffer.from(hex, "hex");
  }
  return crypto.createHash("sha256").update(hex || "alv-dev-fallback-key").digest();
}

/**
 * Cifra un texto con AES-256-GCM generando IV único de 12 bytes y Auth Tag de 16 bytes.
 * Formato de salida compatible con el CHECK de PostgreSQL: "<iv>.<authTag>.<ciphertext>" en base64url.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/**
 * Descifra un payload "<iv>.<authTag>.<ciphertext>" cifrado con AES-256-GCM.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Formato de texto cifrado inválido");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Genera código OTP numérico criptográficamente seguro de 6 dígitos y su hash HMAC-SHA256.
 */
export function generateNumericOtp(): { code: string; hash: string } {
  const num = crypto.randomInt(0, 1_000_000);
  const code = String(num).padStart(6, "0");
  return { code, hash: hashOtpCode(code) };
}

export function hashOtpCode(code: string): string {
  const secret = process.env.OTP_HMAC_SECRET || process.env.API_ENCRYPTION_SECRET || "alv-otp";
  return crypto.createHmac("sha256", secret).update(code.trim()).digest("hex");
}

export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "utf8");
  const b = Buffer.from(bHex, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
