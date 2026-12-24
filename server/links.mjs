import {parseDocument} from './recipe-document.mjs'
import { BlockList, isIP } from 'node:net'
import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { getCACertificates } from 'node:tls'
import { gunzipSync, brotliDecompressSync, inflateSync } from 'node:zlib'
import { collect, isObject, MiB, Problem } from './common.mjs'

// Skip special-purpose addresses in addition to private and local addresses.
// Reject a mixed DNS answer even when its first address is publicly routable.
const denied = new BlockList()
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.31.196.0/24', '192.52.193.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '192.175.48.0/24', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
  '224.0.0.0/3', '168.63.129.16/32', // Azure platform virtual address
  '2001::/23', '2001:db8::/32', '2002::/16', '2620:4f:8000::/48', '3fff::/20',
]) {
  const [ip, bits] = range.split('/')
  denied.addSubnet(ip, +bits, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
export function publicIP(ip) {
  if (isIP(ip) === 4) return !denied.check(ip, 'ipv4')
  return isIP(ip) === 6 && !ip.includes('%') && globalV6.check(ip, 'ipv6') && !denied.check(ip, 'ipv6')
}

function invalidUrl() {
  throw new Problem(400, 'Indsæt et offentligt link til en opskrift. Interne adresser, login og særlige porte er blokeret.')
}

export async function resolveTarget(input, previous, resolve = lookup) {
  if (typeof input !== 'string' || !input.trim() || input.length > 4096 || /[\u0000-\u001f\\]/.test(input)) invalidUrl()
  let url
  try { url = new URL(input, previous) } catch { invalidUrl() }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
      (previous?.protocol === 'https:' && url.protocol !== 'https:')) invalidUrl()
  // The bare host redirects even HTTPS visitors to HTTP. Use its HTTPS
  // canonical recipe site directly and retain the downgrade block at every hop.
  if(url.hostname==='valdemarsro.dk'){url.hostname='www.valdemarsro.dk';url.protocol='https:'}
  url.hash = ''
  const host = url.hostname.replace(/\.$/, '')
  // Require a public DNS name. URL normalisation already turns unusual numeric IPv4 forms into dotted notation.
  if (!host.includes('.') || host.length > 253 || isIP(host) ||
      !host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
      /\.(?:local|lan|localhost|home|internal|onion|arpa|invalid)$/i.test(host)) invalidUrl()
  const answers = await resolve(host, { all: true, order: 'ipv4first' })
  if (!answers.length || !answers.every(({ address }) => publicIP(address))) invalidUrl()
  return { url, address: answers[0].address }
}

let roots
function download({ url, address }, signal) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http
    // Connect directly to the vetted IP. Preserve Host, SNI and verification of
    // the original certificate name. One fresh connection per hop, no second lookup.
    const request = client.get({
      hostname: address,
      path: url.pathname + url.search,
      servername: url.hostname.replace(/\.$/, ''),
      // Include certificates trusted by Windows, including managed networks.
      ca: roots ??= [...getCACertificates('default'), ...getCACertificates('system')],
      agent: false, signal,
      headers: {
        Host: url.host,
        Accept: 'text/html, application/xhtml+xml, application/ld+json, application/json',
        'Accept-Encoding': 'gzip, br',
        'User-Agent': 'CookbookRecipeImport/1.0',
      },
    }, resolve)
    request.on('error', reject)
  })
}

async function retrieve(input, signal, resolve, request) {
  let previous
  for (let hop = 0; hop <= 4; hop++) {
    const target = await resolveTarget(input, previous, resolve)
    signal.throwIfAborted()
    const response = await request(target, signal)
    try {
      if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
        previous = target.url
        input = response.headers.location
        continue
      }
      const type = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      if (response.statusCode !== 200 || !['text/html', 'application/xhtml+xml', 'application/ld+json', 'application/json'].includes(type)) {
        throw new Problem(422, 'Siden gav ingen brugbar opskrift. Indsæt i stedet teksten eller et billede.')
      }
      let bytes = await collect(response, 4 * MiB)
      const encoding = response.headers['content-encoding']?.toLowerCase() || 'identity'
      if (encoding !== 'identity') {
        const decoder = new Map([['gzip', gunzipSync], ['br', brotliDecompressSync], ['deflate', inflateSync]]).get(encoding)
        if (!decoder) throw new Problem(422, 'Uunderstøttet komprimering. Kopiér teksten fra siden.')
        bytes = decoder(bytes, { maxOutputLength: 4 * MiB })
      }
      const charset = /charset\s*=\s*['"]?(?:iso-8859-1|windows-1252)/i.test(response.headers['content-type']) ? 'windows-1252' : 'utf-8'
      const data = documentFields(new TextDecoder(charset).decode(bytes), type.endsWith('json'))
      return { ...data, url: target.url.href }
    } finally { response.destroy() }
  }
  throw new Problem(422, 'For mange viderestillinger. Prøv den endelige adresse eller indsæt teksten.')
}

export async function importLink(input, { resolve = lookup, request = download, signal } = {}) {
  const timeout = AbortSignal.timeout(15000)
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    return await Promise.race([
      retrieve(input, deadline, resolve, request),
      new Promise((_, reject) => deadline.addEventListener('abort', () => reject(deadline.reason), { once: true })),
    ])
  } catch (error) {
    if (error instanceof Problem) throw error
    throw new Problem(502, 'Siden kunne ikke hentes. Kontrollér forbindelsen, eller indsæt teksten fra siden.')
  }
}

function documentFields(doc,json) {
  const parsed=parseDocument(doc,json)
  if(!parsed)throw new Problem(422,'Der mangler ingredienser eller trin. Brug et direkte link til én opskrift, eller indsæt teksten.')
  return parsed
}
export function extractRecipe(doc,json=false){return documentFields(doc,json).text}
