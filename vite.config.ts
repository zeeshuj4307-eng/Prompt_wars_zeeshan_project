import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { analyzePhoto, readVisionConfig, type VisionConfig } from './server/verify'
import { reviewTeam } from './server/review'
import { isSameOrigin, rateLimit } from './server/guard'

const MAX_BODY_BYTES = 3_000_000

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(payload))
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('That image is too large to verify.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function apiPlugin(config: VisionConfig): Plugin {
  const blocked = (req: IncomingMessage, res: ServerResponse, scope: string): boolean => {
    if (!isSameOrigin(req.headers)) {
      sendJson(res, 403, { error: 'This endpoint only accepts requests from the app.' })
      return true
    }
    const client = req.socket.remoteAddress ?? 'local'
    if (!rateLimit(`${scope}:${client}`, 10, 60_000)) {
      sendJson(res, 429, { error: 'Too many requests. Please wait a minute and try again.' })
      return true
    }
    return false
  }

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    if (!path.startsWith('/api/')) {
      next()
      return
    }

    if (path === '/api/health') {
      // Deliberately minimal: no provider, model name or key state beyond a boolean.
      sendJson(res, 200, { ai: Boolean(config.apiKey) })
      return
    }

    if (path === '/api/team-review') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'Use POST for this endpoint.' })
        return
      }
      if (blocked(req, res, 'review')) return
      try {
        const raw = await readBody(req)
        let parsed: unknown
        try {
          parsed = JSON.parse(raw)
        } catch {
          sendJson(res, 400, { error: 'Expected a JSON body.' })
          return
        }
        const result = await reviewTeam(parsed, config)
        if (!result.ok) {
          if (result.code === 'not_configured' || result.code === 'bad_input') {
            sendJson(res, result.status, { error: result.message, code: result.code })
          } else {
            console.error('[commitflow] team review failed:', result.message)
            sendJson(res, 502, {
              error: 'The team review is unavailable right now. Try again shortly.',
              code: 'unavailable',
            })
          }
          return
        }
        sendJson(res, 200, { summary: result.summary })
      } catch (error) {
        console.error('[commitflow] request failed:', error)
        sendJson(res, 500, { error: 'Something went wrong. Please try again.' })
      }
      return
    }

    if (path === '/api/verify-photo') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'Use POST for this endpoint.' })
        return
      }
      if (blocked(req, res, 'verify')) return
      try {
        const raw = await readBody(req)
        let parsed: unknown
        try {
          parsed = JSON.parse(raw)
        } catch {
          sendJson(res, 400, { error: 'Expected a JSON body.' })
          return
        }
        const body = parsed as { image?: unknown }
        const result = await analyzePhoto(body.image, config)
        if (!result.ok) {
          if (result.code === 'not_configured' || result.code === 'bad_image' || result.code === 'too_large') {
            sendJson(res, result.status, { error: result.message, code: result.code })
          } else {
            console.error('[commitflow] photo verification failed:', result.message)
            sendJson(res, 502, {
              error: 'Verification is unavailable right now. Your photo was not accepted.',
              code: 'unavailable',
            })
          }
          return
        }
        sendJson(res, 200, { summary: result.summary })
      } catch (error) {
        console.error('[commitflow] request failed:', error)
        sendJson(res, 500, { error: 'Something went wrong. Please try again.' })
      }
      return
    }

    sendJson(res, 404, { error: 'Not found.' })
  }

  return {
    name: 'commitflow-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void middleware(req as IncomingMessage, res as ServerResponse, next)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void middleware(req as IncomingMessage, res as ServerResponse, next)
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), apiPlugin(readVisionConfig(env))],
    server: { host: '127.0.0.1', port: 5180 },
    preview: { host: '127.0.0.1', port: 5180 },
  }
})
