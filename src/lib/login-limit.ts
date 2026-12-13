type Bucket = { count: number; reset: number };

export function createLoginLimit(limit = 8, windowMs = 15 * 60 * 1000) {
  const buckets = new Map<string, Bucket>();

  return {
    blocked(key: string, now = Date.now()): boolean {
      const bucket = buckets.get(key);
      if (!bucket || bucket.reset <= now) return false;
      return bucket.count >= limit;
    },
    fail(key: string, now = Date.now()): void {
      const bucket = buckets.get(key);
      if (!bucket || bucket.reset <= now) {
        buckets.set(key, { count: 1, reset: now + windowMs });
        return;
      }
      bucket.count += 1;
    },
    clear(key: string): void {
      buckets.delete(key);
    },
  };
}

export const loginLimit = createLoginLimit();
