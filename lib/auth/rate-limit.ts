const WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 5;

const globalForRateLimit = globalThis as typeof globalThis & {
  __typoPinFailures?: Map<string, number[]>;
};

function getStore(): Map<string, number[]> {
  if (!globalForRateLimit.__typoPinFailures) {
    globalForRateLimit.__typoPinFailures = new Map();
  }
  return globalForRateLimit.__typoPinFailures;
}

function prune(profileId: string, now: number): number[] {
  const store = getStore();
  const timestamps = (store.get(profileId) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (timestamps.length === 0) {
    store.delete(profileId);
  } else {
    store.set(profileId, timestamps);
  }
  return timestamps;
}

export interface RateLimitStatus {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

export function checkPinRateLimit(profileId: string): RateLimitStatus {
  const now = Date.now();
  const timestamps = prune(profileId, now);
  if (timestamps.length >= MAX_ATTEMPTS) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds,
    };
  }
  return {
    allowed: true,
    remainingAttempts: MAX_ATTEMPTS - timestamps.length,
    retryAfterSeconds: 0,
  };
}

export function recordPinFailure(profileId: string): RateLimitStatus {
  const now = Date.now();
  const store = getStore();
  const timestamps = prune(profileId, now);
  timestamps.push(now);
  store.set(profileId, timestamps);
  return checkPinRateLimit(profileId);
}

export function clearPinFailures(profileId: string): void {
  getStore().delete(profileId);
}
