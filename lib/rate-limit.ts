import { ApiError } from "./http";

type Bucket = { count: number; resetAt: number };

const globalStore = globalThis as unknown as {
  __qishengRateLimits?: Map<string, Bucket>;
};

function store() {
  if (!globalStore.__qishengRateLimits) {
    globalStore.__qishengRateLimits = new Map();
  }
  return globalStore.__qishengRateLimits;
}

export type RateLimitResult = {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
};

export function consumeRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const buckets = store();
  const now = Date.now();
  if (buckets.size > 6000) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
    if (buckets.size > 12000) buckets.clear();
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, bucket);
    return {
      ok: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
      resetAt: bucket.resetAt,
    };
  }
  existing.count += 1;
  const ok = existing.count <= limit;
  return {
    ok,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    resetAt: existing.resetAt,
  };
}

export function assertRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message = "操作太频繁，请稍后再试",
) {
  const result = consumeRateLimit(key, limit, windowMs);
  if (!result.ok) {
    throw new ApiError(429, "RATE_LIMITED", message, {
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }
  return result;
}

export function resetRateLimit(key: string) {
  store().delete(key);
}

export function clearRateLimitsForTests() {
  store().clear();
}
