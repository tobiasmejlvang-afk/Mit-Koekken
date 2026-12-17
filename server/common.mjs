// Only these messages may cross the API boundary. Do not expose request bodies,
// network errors, links, provider responses, paths or stack traces to the client.
export class Problem extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const MiB = 1024 * 1024
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export async function collect(input, limit) {
  const chunks = []
  let length = 0
  for await (const chunk of input) {
    length += chunk.byteLength
    if (length > limit) throw new Problem(413, 'Indholdet er for stort. Prøv færre billeder eller mindre filer.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, length)
}

export async function jsonBody(req, limit) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '') || req.headers['content-encoding']) {
    throw new Problem(415, 'Brug ukomprimeret JSON.')
  }
  if (Number(req.headers['content-length']) > limit) throw new Problem(413, 'Indholdet er for stort.')
  const raw = await collect(req.iterator({ destroyOnReturn: false }), limit)
  try {
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
    if (isObject(body)) return body
  } catch {
    // Invalid body, do not log it.
  }
  throw new Problem(400, 'Indholdet kunne ikke læses som et JSON-objekt.')
}

export function respond(res, status, data) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
