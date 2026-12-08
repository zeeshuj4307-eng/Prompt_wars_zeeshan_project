export interface PhotoVerdict {
  summary: string
  ai: boolean
}

export interface HealthInfo {
  ai: boolean
}

/** Only asks whether server-side AI is available; keys and models never reach the browser. */
export async function getHealth(): Promise<HealthInfo> {
  try {
    const response = await fetch('/api/health')
    if (!response.ok) return { ai: false }
    const payload = (await response.json()) as { ai?: unknown }
    return { ai: payload.ai === true }
  } catch {
    return { ai: false }
  }
}

export async function reviewTeam(input: unknown): Promise<{ summary: string; ai: boolean }> {
  try {
    const response = await fetch('/api/team-review', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (!response.ok) return { summary: '', ai: false }
    const payload = (await response.json()) as { summary?: unknown }
    if (typeof payload.summary === 'string' && payload.summary.trim()) {
      return { summary: payload.summary.trim(), ai: true }
    }
  } catch {
    // The client-side review is always available as a fallback.
  }
  return { summary: '', ai: false }
}

export async function verifyPhoto(image: string, fallback: string): Promise<PhotoVerdict> {
  try {
    const response = await fetch('/api/verify-photo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image }),
    })
    if (!response.ok) return { summary: fallback, ai: false }
    const payload = (await response.json()) as { summary?: unknown }
    if (typeof payload.summary === 'string' && payload.summary.trim()) {
      return { summary: payload.summary.trim(), ai: true }
    }
  } catch {
    // Hash verification is still valid without the model.
  }
  return { summary: fallback, ai: false }
}
