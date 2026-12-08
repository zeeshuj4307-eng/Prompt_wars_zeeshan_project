import type { VisionConfig } from './verify'

export type ReviewResult =
  | { ok: true; summary: string }
  | { ok: false; status: number; message: string; code: string }

const SYSTEM_PROMPT = [
  'You are a teaching assistant reviewing one student project team.',
  'You receive JSON with the team status, average progress, deadline counts and each member progress.',
  'Reply in plain text only: two sentences, maximum 45 words.',
  'Name the single biggest risk with concrete numbers, then the next action the teacher should take.',
  'No greeting, no markdown, no lists, never invent data that is not in the JSON.',
].join(' ')

function clean(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420)
}

export async function reviewTeam(payload: unknown, config: VisionConfig): Promise<ReviewResult> {
  if (!config.apiKey) {
    return {
      ok: false,
      status: 503,
      message: 'AI team review is not configured. Add OPENAI_API_KEY to enable it.',
      code: 'not_configured',
    }
  }
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, message: 'Expected a team summary object.', code: 'bad_input' }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25_000)

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        temperature: 0.3,
        max_tokens: 160,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        ok: false,
        status: 502,
        message: `The review model rejected the request (${response.status}). ${detail.slice(0, 160)}`.trim(),
        code: 'upstream',
      }
    }

    const body = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> }
    const raw = body.choices?.[0]?.message?.content
    const summary = typeof raw === 'string' ? clean(raw) : ''
    if (!summary) {
      return { ok: false, status: 502, message: 'The review model returned no text.', code: 'empty' }
    }
    return { ok: true, summary }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      ok: false,
      status: aborted ? 504 : 502,
      message: aborted ? 'The review model timed out.' : 'Could not reach the review model.',
      code: aborted ? 'timeout' : 'network',
    }
  } finally {
    clearTimeout(timeout)
  }
}
