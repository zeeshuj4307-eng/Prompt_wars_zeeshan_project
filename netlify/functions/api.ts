import { analyzePhoto, readVisionConfig } from '../../server/verify'
import { reviewTeam } from '../../server/review'
import { isSameOrigin, rateLimit } from '../../server/guard'

const MAX_BODY_CHARS = 3_000_000

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

/** Same origin + rate limit checks as the dev middleware. */
function guard(request: Request, scope: string): Response | null {
  const headers: Record<string, string | undefined> = {
    origin: request.headers.get('origin') ?? undefined,
    host: request.headers.get('host') ?? undefined,
    'sec-fetch-site': request.headers.get('sec-fetch-site') ?? undefined,
  }
  if (!isSameOrigin(headers)) {
    return json({ error: 'This endpoint only accepts requests from the app.' }, 403)
  }
  const client =
    request.headers.get('x-nf-client-connection-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  if (!rateLimit(`${scope}:${client}`, 10, 60_000)) {
    return json({ error: 'Too many requests. Please wait a minute and try again.' }, 429)
  }
  return null
}

async function readBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_CHARS) {
      return { ok: false, response: json({ error: 'That image is too large to verify.' }, 413) }
    }
    return { ok: true, value: raw ? JSON.parse(raw) : null }
  } catch {
    return { ok: false, response: json({ error: 'Expected a JSON body.' }, 400) }
  }
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '') || '/'
  const route = path.replace(/\/+$/, '') || '/'
  const config = readVisionConfig(process.env as Record<string, string | undefined>)

  try {
    if (route === '/health') {
      return json({ ai: Boolean(config.apiKey) })
    }

    if (route === '/verify-photo') {
      if (request.method !== 'POST') return json({ error: 'Use POST for this endpoint.' }, 405)
      const blocked = guard(request, 'verify')
      if (blocked) return blocked

      const body = await readBody(request)
      if (!body.ok) return body.response

      const image = (body.value as { image?: unknown } | null)?.image
      const result = await analyzePhoto(image, config)
      if (!result.ok) {
        if (result.code === 'not_configured' || result.code === 'bad_image' || result.code === 'too_large') {
          return json({ error: result.message, code: result.code }, result.status)
        }
        console.error('[commitflow] photo verification failed:', result.message)
        return json(
          { error: 'Verification is unavailable right now. Your photo was not accepted.', code: 'unavailable' },
          502,
        )
      }
      return json({ summary: result.summary })
    }

    if (route === '/team-review') {
      if (request.method !== 'POST') return json({ error: 'Use POST for this endpoint.' }, 405)
      const blocked = guard(request, 'review')
      if (blocked) return blocked

      const body = await readBody(request)
      if (!body.ok) return body.response

      const result = await reviewTeam(body.value, config)
      if (!result.ok) {
        if (result.code === 'not_configured' || result.code === 'bad_input') {
          return json({ error: result.message, code: result.code }, result.status)
        }
        console.error('[commitflow] team review failed:', result.message)
        return json({ error: 'The team review is unavailable right now. Try again shortly.', code: 'unavailable' }, 502)
      }
      return json({ summary: result.summary })
    }

    return json({ error: 'Not found.' }, 404)
  } catch (error) {
    console.error('[commitflow] function failed:', error)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
}
