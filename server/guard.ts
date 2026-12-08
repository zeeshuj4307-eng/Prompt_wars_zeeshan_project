export type HeaderBag = Record<string, string | string[] | undefined>

/**
 * Blocks cross-site form posts and other origins from spending the owner's
 * model credits through this server. Local tools without an Origin header
 * (curl, health checks) are still allowed because they cannot leak data.
 */
export function isSameOrigin(headers: HeaderBag): boolean {
  const site = headers['sec-fetch-site']
  if (typeof site === 'string' && site === 'cross-site') return false

  const origin = headers.origin
  const host = headers.host
  if (typeof origin !== 'string' || typeof host !== 'string') return true

  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

const buckets = new Map<string, number[]>()

/** Small in-memory sliding window so a single client cannot hammer an endpoint. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const recent = (buckets.get(key) ?? []).filter((stamp) => now - stamp < windowMs)

  if (recent.length >= limit) {
    buckets.set(key, recent)
    return false
  }

  recent.push(now)
  buckets.set(key, recent)

  if (buckets.size > 400) {
    for (const [bucketKey, stamps] of buckets) {
      if (stamps.every((stamp) => now - stamp >= windowMs)) buckets.delete(bucketKey)
    }
  }
  return true
}
