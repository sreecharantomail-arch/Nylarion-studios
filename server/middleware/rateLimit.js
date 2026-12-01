import { getClientIp } from './security.js';

export function createRateLimiter({ windowMs, maxRequests, keyPrefix = 'rl', message = 'Too many requests. Please wait before trying again.' }) {
  const buckets = new Map();

  // Periodic cleanup of expired entries
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of buckets.entries()) {
      if (now >= record.resetAt) buckets.delete(key);
    }
  }, Math.max(windowMs, 30_000));
  timer.unref?.();

  return (req, res, next) => {
    const now = Date.now();
    const key = `${keyPrefix}:${getClientIp(req)}`;
    let record = buckets.get(key);
    if (!record || now >= record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
      buckets.set(key, record);
    }
    record.count += 1;

    const remaining = Math.max(0, maxRequests - record.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(record.resetAt / 1000)));

    if (record.count > maxRequests) {
      return res.status(429).json({ error: message });
    }
    return next();
  };
}

export class DailyQuotaTracker {
  constructor() {
    this.usage = new Map();
  }

  checkAndConsume(bucket, ip, dailyLimit) {
    const day = new Date().toISOString().slice(0, 10);
    const key = `${day}:${bucket}:${ip}`;
    const current = this.usage.get(key) || 0;
    if (current >= dailyLimit) {
      return { allowed: false, used: current, limit: dailyLimit };
    }
    this.usage.set(key, current + 1);
    return { allowed: true, used: current + 1, limit: dailyLimit };
  }
}

export const aiDailyQuota = new DailyQuotaTracker();

