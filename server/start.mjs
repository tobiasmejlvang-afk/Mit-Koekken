import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsonBody, respond, Problem, MiB } from './common.mjs'
import { importLink } from './links.mjs'
import { snapshotStore, sameSecret } from './sync.mjs'
import { createKitchen, isKitchenPath, maxBody, unavailable } from './kitchen/kitchen.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const media = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.webmanifest':'application/manifest+json', '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.ico':'image/x-icon', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.avif':'image/avif', '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf',
  '.wasm':'application/wasm', '.gz':'application/gzip', '.traineddata':'application/octet-stream', '.onnx':'application/octet-stream',
  '.bcmap':'application/octet-stream', '.pfb':'application/octet-stream', '.txt':'text/plain; charset=utf-8', '.bin':'application/octet-stream',
  '.wav':'audio/wav', '.mp3':'audio/mpeg',
}))

function notFound() { throw new Problem(404, 'Siden eller filen findes ikke.') }

async function serveFile(req, res, dist, pathname) {
  let name
  try { name = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1)) }
  catch { notFound() }
  const mime = media.get(path.extname(name).toLowerCase())
  if (!mime || /[\\\0:]/.test(name) || name.split('/').some(s => !s || s.startsWith('.') || /[. ]$/.test(s))) notFound()
  const file = await realpath(path.resolve(dist, name)).catch(notFound)
  if (!file.startsWith((await realpath(dist)) + path.sep)) notFound()
  const bytes = await readFile(file).catch(notFound)
  if (name === 'sw.js') res.setHeader('Service-Worker-Allowed', '/')
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': bytes.length,
    'Cache-Control': name.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(req.method === 'HEAD' ? undefined : bytes)
}

const local = new BlockList()
for (const [prefix, bits] of [['127.0.0.0',8],['10.0.0.0',8],['172.16.0.0',12],['192.168.0.0',16]]) {
  local.addSubnet(prefix, bits)
}
local.addAddress('::1', 'ipv6')
local.addSubnet('fc00::', 7, 'ipv6')
function isLocal(ip) {
  return isIP(ip) && local.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}
function loopback(ip) { return ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost'].includes(ip) }
function accessAllowed(env, req, res) {
  if (loopback(req.socket.remoteAddress)) return true
  const auth = req.headers.authorization || ''
  const pair = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString('utf8') : ''
  if (pair.startsWith('kok:') && sameSecret(env.BK_NETWORK_PASSWORD, pair.slice(4))) return true
  res.setHeader('WWW-Authenticate', 'Basic realm="Koekken", charset="UTF-8"')
  return false
}

export function createApp(env = process.env, appRoot = root) {
  const host = env.BK_HOST || '127.0.0.1'
  const port = Number(env.BK_PORT || 4173)
  const tls = !!(env.BK_TLS_CERT && env.BK_TLS_KEY)
  const token = env.BK_SYNC_TOKEN || ''
  const kitchen = createKitchen(env)
  const storage = snapshotStore(path.join(appRoot, '.bk-data'))
  const dist = path.join(appRoot, 'dist')
  const origin = env.BK_ORIGIN || ''
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Ugyldig BK_PORT.')
  if (!!env.BK_TLS_CERT !== !!env.BK_TLS_KEY) throw new Error('Angiv både BK_TLS_CERT og BK_TLS_KEY.')
  if (token && !/^[A-Za-z0-9._~-]{24,256}$/.test(token)) throw new Error('BK_SYNC_TOKEN skal være 24–256 sikre tegn uden mellemrum.')
  if (!loopback(host) && (!isLocal(host) || !tls || !origin || (env.BK_NETWORK_PASSWORD || '').length < 16)) {
    throw new Error('Netværksbrug kræver privat IP, TLS, BK_ORIGIN og BK_NETWORK_PASSWORD på mindst 16 tegn.')
  }
  if (origin && (new URL(origin).origin !== origin || !origin.startsWith(tls ? 'https://' : 'http://'))) {
    throw new Error('BK_ORIGIN skal angive protokol, værtsnavn og evt. port uden sti.')
  }
  const tlsOptions = tls && { cert: readFileSync(env.BK_TLS_CERT), key: readFileSync(env.BK_TLS_KEY) }
  const server = tls ? https.createServer(tlsOptions) : http.createServer()
  let running = 0
  server.on('request', async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval' blob:",
      "style-src 'self' 'unsafe-inline'", "worker-src 'self' blob:",
      "img-src 'self' data: blob:", "font-src 'self' data: blob:", "connect-src 'self' blob: data: https://*.supabase.co",
      "media-src 'self' blob: data:", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
    ].join('; '))
    try {
      const current = (tls ? 'https://' : 'http://') + req.headers.host
      const localPort = req.socket.localPort
      const validHost = origin ? current === origin : ['127.0.0.1', 'localhost', '[::1]'].some(name =>
        req.headers.host === name + ':' + localPort || (req.headers.host === name && localPort === (tls ? 443 : 80)))
      if (!validHost || !isLocal(req.socket.remoteAddress) || req.url[0] !== '/' || req.url.startsWith('//')) {
        throw new Problem(403, 'Brug den adresse som serveren viser.')
      }
      const pathname = req.url.split('?')[0]
      const method = req.method
      const api = pathname.startsWith('/api/')
      if (api && ((req.headers.origin && req.headers.origin !== current) ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin'))) {
        throw new Problem(403, 'Åbn appen direkte på serverens adresse.')
      }
      if (pathname === '/api/status' && method === 'GET') {
        return respond(res, 200, { sync: !!token, ai: false, link: true, ...kitchen.status, provider: '' })
      }
      if (pathname === '/api/sync' && ['GET', 'PUT'].includes(method)) {
        if (!token) throw new Problem(503, 'Synkronisering er slået fra på serveren. Dine data ligger lokalt.')
        if (!sameSecret('Bearer ' + token, req.headers.authorization)) throw new Problem(401, 'Kontrollér synkroniseringsnøglen.')
        if (method === 'GET') return respond(res, 200, await storage.current())
        const result = await storage.update(await jsonBody(req, 192 * MiB))
        return respond(res, result.error ? 409 : 200, result)
      }
      if (['/', '/index.html', '/adgang', '/api/ai', '/api/link'].includes(pathname) && !accessAllowed(env, req, res)) {
        throw new Problem(401, 'Log ind med netværksadgangen på /adgang, og prøv igen.')
      }
      if (pathname === '/adgang' && method === 'GET') {
        res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store' })
        return res.end()
      }
      // Gratisudgaven læser aldrig gamle modelindstillinger.
      if (pathname === '/api/ai') throw new Problem(503, 'Brug enhedens funktioner eller den lokale billedmodel.')
      if (isKitchenPath(pathname)) {
        if (!accessAllowed(env, req, res)) throw new Problem(401, unavailable)
        if (method !== 'POST') throw new Problem(405, 'Brug POST.')
        if (req.headers.origin !== current) throw new Problem(403, 'Åbn appen direkte på serverens adresse.')
      }
      if (method === 'POST' && (isKitchenPath(pathname) || pathname === '/api/link')) {
        if (running >= 4) throw new Problem(429, 'Serveren er optaget. Prøv igen om lidt.')
        running++
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        try {
          if (isKitchenPath(pathname)) {
            const body = await jsonBody(req, maxBody(pathname))
            const result = await kitchen(pathname, body, controller.signal)
            return respond(res, result.status, result.body)
          }
          const { url } = await jsonBody(req, 16 * 1024)
          return respond(res, 200, await importLink(url, { signal: controller.signal }))
        } finally { running-- }
      }
      if (api) notFound()
      if (method !== 'GET' && method !== 'HEAD') throw new Problem(405, 'Metoden understøttes ikke.')
      return await serveFile(req, res, dist, pathname)
    } catch (error) {
      if (!req.complete) { res.setHeader('Connection', 'close'); req.resume() }
      if (error instanceof Problem) return respond(res, error.status, { error: error.message })
      respond(res, 500, { error: 'Serveren kunne ikke afslutte handlingen. Bevar den lokale kopi og prøv igen.' })
    }
  })
  return { server, host, port, address: origin || (tls ? 'https://' : 'http://') + (host === '::1' ? '[::1]' : host) + ':' + port }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const envFile = path.join(root, '.env')
  if (existsSync(envFile)) process.loadEnvFile(envFile)
  if (!existsSync(path.join(root, 'dist/index.html'))) console.warn('Der mangler en bygget brugerflade i dist. Kør build først.')
  const { server, host, port, address } = createApp()
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? 'Porten er i brug. Kontrollér om appen allerede kører.' : 'Serveren kunne ikke starte. Kontrollér netværksindstillingerne.')
    process.exitCode = 1
  })
  server.listen(port, host, () => console.log('Åbn ' + address + '/ · Stop serveren med Ctrl+C.'))
}
