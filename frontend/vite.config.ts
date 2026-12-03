import { spawn } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const updaterPath = fileURLToPath(new URL('./scripts/fetch-war-thunder-profiles.mjs', import.meta.url))
const maxRequestBytes = 16_384

class InvalidRequestError extends Error {}

function sendJson(response: ServerResponse, status: number, body: object) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.end(JSON.stringify(body))
}

function sendUpdateEvent(response: ServerResponse, event: object) {
  response.write(`${JSON.stringify(event)}\n`)
}

function readRequestBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = ''
    let tooLarge = false
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => {
      if (tooLarge) return
      body += chunk
      if (Buffer.byteLength(body, 'utf8') > maxRequestBytes) {
        tooLarge = true
        body = ''
      }
    })
    request.on('end', () => {
      if (tooLarge) {
        reject(new InvalidRequestError('Request body is too large.'))
        return
      }
      try {
        resolve(JSON.parse(body))
      } catch {
        reject(new InvalidRequestError('Request body must be valid JSON.'))
      }
    })
    request.on('error', reject)
  })
}

function isSameOriginLocalRequest(request: IncomingMessage) {
  const origin = request.headers.origin
  const host = request.headers.host
  if (!origin || !host) return false
  try {
    const url = new URL(origin)
    return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.host === host
  } catch {
    return false
  }
}

const localProfileUpdater: Plugin = {
  name: 'local-profile-updater',
  apply: 'serve' as const,
  configureServer(server) {
    server.middlewares.use('/__local/fetch-wt-profiles', async (request, response) => {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, output: 'Only POST requests are supported.' })
        return
      }
      if (!isSameOriginLocalRequest(request)) {
        sendJson(response, 403, { ok: false, output: 'This endpoint only accepts same-origin localhost requests.' })
        return
      }

      try {
        const body = await readRequestBody(request)
        const cookieHeader =
          typeof body === 'object' && body !== null && 'cookieHeader' in body ? body.cookieHeader : undefined
        if (
          typeof cookieHeader !== 'string' ||
          !cookieHeader.trim() ||
          /[\r\n]/.test(cookieHeader) ||
          Buffer.byteLength(cookieHeader, 'utf8') > maxRequestBytes
        ) {
          sendJson(response, 400, { ok: false, output: 'A valid single-line Cookie header is required.' })
          return
        }

        const child = spawn(process.execPath, [updaterPath], {
          env: { ...process.env, CF_CLEARANCE: '', WT_COOKIE_HEADER: cookieHeader.trim() },
        })
        response.statusCode = 200
        response.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
        response.setHeader('Cache-Control', 'no-cache, no-transform')
        sendUpdateEvent(response, { type: 'output', text: 'Updater başlatıldı.\n' })
        child.stdout.on('data', (chunk: Buffer) => {
          sendUpdateEvent(response, { type: 'output', text: chunk.toString() })
        })
        child.stderr.on('data', (chunk: Buffer) => {
          sendUpdateEvent(response, { type: 'output', text: chunk.toString() })
        })
        let finished = false
        const finish = (ok: boolean, exitCode: number | null, error?: Error) => {
          if (finished) return
          finished = true
          if (error) {
            sendUpdateEvent(response, { type: 'output', text: `${error.message}\n` })
          }
          sendUpdateEvent(response, { type: 'complete', ok, exitCode })
          response.end()
        }
        child.once('error', (error) => finish(false, null, error))
        child.once('close', (exitCode) => finish(exitCode === 0, exitCode))
      } catch (error) {
        if (response.headersSent) {
          sendUpdateEvent(response, {
            type: 'complete',
            ok: false,
            exitCode: null,
            error: error instanceof Error ? error.message : 'Could not run the local updater.',
          })
          response.end()
          return
        }
        sendJson(response, error instanceof InvalidRequestError ? 400 : 500, {
          ok: false,
          output: error instanceof Error ? error.message : 'Could not run the local updater.',
        })
      }
    })
  },
}

export default defineConfig({
  base: '/',
  plugins: [react(), localProfileUpdater],
  server: {
    host: '127.0.0.1',
    open: '/',
  },
})