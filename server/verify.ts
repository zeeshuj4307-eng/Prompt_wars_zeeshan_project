export interface VisionConfig {
  apiKey: string
  baseUrl: string
  model: string
}

export type VisionResult =
  | { ok: true; summary: string }
  | { ok: false; status: number; message: string; code: string }

const MAX_IMAGE_CHARS = 2_600_000

const SYSTEM_PROMPT = [
  'You verify student proof-of-work screenshots for a project tracker.',
  'Reply with exactly one sentence, maximum 18 words, starting with "Verified:" and then a plain description of the work that is visibly shown.',
  'Name concrete artefacts you can actually see (a dashboard, code editor, wireframe, spreadsheet, hardware rig, rendered UI, test output).',
  'Never invent details, never judge quality, never mention the student or use markdown.',
].join(' ')

export function readVisionConfig(env: Record<string, string | undefined>): VisionConfig {
  return {
    apiKey: (env.OPENAI_API_KEY ?? '').trim(),
    baseUrl: (env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
    model: (env.VISION_MODEL ?? 'gpt-4o-mini').trim(),
  }
}

function normalise(value: string): string {
  const cleaned = value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim()
  if (!cleaned) return ''
  const withoutPrefix = cleaned.replace(/^verified\s*[:\-–—]\s*/i, '')
  const summary = withoutPrefix.slice(0, 200).trim()
  return summary ? `Verified: ${summary}` : ''
}

function readText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (part && typeof part === 'object' && 'text' in part) {
          const text = (part as { text: unknown }).text
          return typeof text === 'string' ? text : ''
        }
        return ''
      })
      .join(' ')
  }
  return ''
}

export async function analyzePhoto(image: unknown, config: VisionConfig): Promise<VisionResult> {
  if (!config.apiKey) {
    return {
      ok: false,
      status: 503,
      message: 'AI visual verification is not configured. Add OPENAI_API_KEY to enable it.',
      code: 'not_configured',
    }
  }
  if (typeof image !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/i.test(image)) {
    return { ok: false, status: 400, message: 'Expected a base64 PNG, JPG or WebP data URL.', code: 'bad_image' }
  }
  if (image.length > MAX_IMAGE_CHARS) {
    return { ok: false, status: 413, message: 'That image is too large to verify.', code: 'too_large' }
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
        temperature: 0.2,
        max_tokens: 90,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Describe the work shown in this proof-of-work image.' },
              { type: 'image_url', image_url: { url: image } },
            ],
          },
        ],
      }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        ok: false,
        status: 502,
        message: `The vision model rejected the request (${response.status}). ${detail.slice(0, 180)}`.trim(),
        code: 'upstream',
      }
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const summary = normalise(readText(payload.choices?.[0]?.message?.content))
    if (!summary) {
      return { ok: false, status: 502, message: 'The vision model returned no summary.', code: 'empty' }
    }
    return { ok: true, summary }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      ok: false,
      status: aborted ? 504 : 502,
      message: aborted ? 'The vision model timed out.' : 'Could not reach the vision model.',
      code: aborted ? 'timeout' : 'network',
    }
  } finally {
    clearTimeout(timeout)
  }
}
