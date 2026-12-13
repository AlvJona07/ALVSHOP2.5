import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

let upstashClient: Redis | null = null;

function getUpstash(): Redis | null {
  if (upstashClient) return upstashClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    upstashClient = new Redis({ url, token });
    return upstashClient;
  }
  return null;
}

// Respaldo en memoria para desarrollo local cuando aún no se configura Upstash Redis
const memoryCache = new Map<string, { value: unknown; expiresAt: number }>();
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getUpstash();
  if (redis) {
    try {
      return (await redis.get<T>(key)) ?? null;
    } catch {
      return null;
    }
  }
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return hit.value as T;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getUpstash();
  if (redis) {
    try {
      await redis.set(key, value, { ex: ttlSeconds });
      return;
    } catch {
      // fallback below
    }
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function cacheInvalidate(...keys: string[]): Promise<void> {
  const redis = getUpstash();
  if (redis && keys.length > 0) {
    try {
      await redis.del(...keys);
    } catch {
      // ignore
    }
  }
  for (const k of keys) {
    memoryCache.delete(k);
    for (const mk of memoryCache.keys()) {
      if (mk.startsWith(k)) memoryCache.delete(mk);
    }
  }
}

/**
 * Bloqueo distribuido atómico (SET NX EX) para neutralizar envíos concurrentes
 * de comprobantes Binance Pay por transaction_id y user_id (Sección 6.6.4).
 */
export async function acquireDistributedLock(key: string, ttlSeconds = 15): Promise<boolean> {
  const lockKey = `lock:${key}`;
  const redis = getUpstash();
  if (redis) {
    const res = await redis.set(lockKey, "1", { nx: true, ex: ttlSeconds });
    return res === "OK";
  }
  const existing = memoryCache.get(lockKey);
  if (existing && Date.now() < existing.expiresAt) return false;
  memoryCache.set(lockKey, { value: "1", expiresAt: Date.now() + ttlSeconds * 1000 });
  return true;
}

export async function releaseDistributedLock(key: string): Promise<void> {
  await cacheInvalidate(`lock:${key}`);
}

/**
 * Lista de Revocación en Tiempo Real — Redis Kill-Switch (Sección 6.4.1).
 */
export interface UserKillSwitchState {
  status: "active" | "suspended";
  tokenVersion: number;
  updatedAt: number;
}

export async function setUserKillSwitch(
  userId: string,
  status: "active" | "suspended"
): Promise<void> {
  const key = `user_status:${userId}`;
  const prev = await cacheGet<UserKillSwitchState>(key);
  const next: UserKillSwitchState = {
    status,
    tokenVersion: (prev?.tokenVersion || 0) + 1,
    updatedAt: Date.now(),
  };
  await cacheSet(key, next, 60 * 60 * 24 * 30);
}

export async function isUserBlockedByKillSwitch(userId: string): Promise<boolean> {
  const state = await cacheGet<UserKillSwitchState>(`user_status:${userId}`);
  return state?.status === "suspended";
}

/**
 * Rate Limiting Segmentado en 3 Niveles (Sección 6.7.1).
 */
export type RateLimitProfile =
  | "login" // 5 cada 10 min
  | "register_guest" // 3 por hora
  | "coupon_redeem" // 5 cada 10 min
  | "binance_verify" // 6 por minuto
  | "player_validator" // 60 por minuto
  | "support_msg" // 10 cada 30s
  | "social_action"; // 20 por minuto

const PROFILE_RULES: Record<RateLimitProfile, { limit: number; windowSec: number }> = {
  login: { limit: 5, windowSec: 600 },
  register_guest: { limit: 3, windowSec: 3600 },
  coupon_redeem: { limit: 5, windowSec: 600 },
  binance_verify: { limit: 6, windowSec: 60 },
  player_validator: { limit: 60, windowSec: 60 },
  support_msg: { limit: 10, windowSec: 30 },
  social_action: { limit: 20, windowSec: 60 },
};

const upstashLimiters = new Map<RateLimitProfile, Ratelimit>();

export async function checkRateLimit(
  profile: RateLimitProfile,
  identifier: string
): Promise<{ allowed: boolean; remaining: number }> {
  const rule = PROFILE_RULES[profile];
  const redis = getUpstash();

  if (redis) {
    let limiter = upstashLimiters.get(profile);
    if (!limiter) {
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(rule.limit, `${rule.windowSec} s`),
        prefix: `alv_rl:${profile}`,
      });
      upstashLimiters.set(profile, limiter);
    }
    const res = await limiter.limit(identifier);
    return { allowed: res.success, remaining: res.remaining };
  }

  // Respaldo local en memoria
  const bucketKey = `rl:${profile}:${identifier}`;
  const now = Date.now();
  const hit = memoryBuckets.get(bucketKey);
  if (!hit || now > hit.resetAt) {
    memoryBuckets.set(bucketKey, { count: 1, resetAt: now + rule.windowSec * 1000 });
    return { allowed: true, remaining: rule.limit - 1 };
  }
  if (hit.count >= rule.limit) {
    return { allowed: false, remaining: 0 };
  }
  hit.count += 1;
  return { allowed: true, remaining: rule.limit - hit.count };
}
