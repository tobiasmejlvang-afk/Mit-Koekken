// Grænsekontrol af genkodede canvas-fotos i Node 24. Ingen pixelafkodning.
import { crc32 } from 'node:zlib'

const MiB = 1024 * 1024
const bad = 'Billedformatet er ugyldigt. Eksportér igen som JPEG, PNG eller WebP.'
function check(ok, message = bad, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
function dimensions(w, h) {
  check(w > 0 && h > 0)
  check(w <= 4096 && h <= 4096 && w * h <= 8_000_000,
    'Formindsk billedet til højst 4096 px pr. side og 8 megapixel.', 413)
}

function png(b) {
  check(b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
  let data = false, chunks = 0
  for (let p = 8; p + 12 <= b.length;) {
    const n = b.readUInt32BE(p), end = p + 12 + n
    check(end <= b.length && ++chunks <= 4096)
    check(crc32(b.subarray(p + 4, end - 4)) === b.readUInt32BE(end - 4))
    const tag = b.toString('latin1', p + 4, p + 8)
    if (p === 8) {
      check(tag === 'IHDR' && n === 13 && b[p + 16] === 8 && [0, 2, 4, 6].includes(b[p + 17]))
      check(!b[p + 18] && !b[p + 19] && b[p + 20] <= 1)
      dimensions(b.readUInt32BE(p + 8), b.readUInt32BE(p + 12))
    } else if (tag === 'IDAT') {
      data ||= n > 0
    } else if (tag === 'IEND') {
      check(data && n === 0 && end === b.length)
      return
    } else {
      // Ingen tekstfelter, EXIF eller animation.
      check(['sRGB', 'gAMA', 'cHRM', 'pHYs', 'iCCP', 'cICP', 'sBIT'].includes(tag))
    }
    p = end
  }
  check(false)
}

function jpeg(b) {
  check(b[0] === 255 && b[1] === 216)
  let frame = false, scan = false, segments = 0, quant = false, huffman = false
  for (let p = 2; p < b.length;) {
    check(++segments <= 4096 && b[p++] === 255)
    while (b[p] === 255) p++
    const code = b[p++]
    if (code === 0xd9) {
      check(scan && p === b.length)
      return
    }
    check(p + 2 <= b.length)
    const n = b.readUInt16BE(p), end = p + n
    check(n >= 2 && end <= b.length)
    if (code === 0xc0 || code === 0xc2) {
      check(!frame && n >= 11 && b[p + 2] === 8)
      check([1, 3].includes(b[p + 7]) && n === 8 + 3 * b[p + 7])
      dimensions(b.readUInt16BE(p + 5), b.readUInt16BE(p + 3))
      frame = true
    } else if (code === 0xda) {
      check(frame && quant && huffman && n >= 8 && n <= 12 && n === 6 + 2 * b[p + 2])
      scan = true
      p = end
      // Spring over komprimerede bytes, byte-stuffing og restart-markører.
      while (p < b.length) {
        if (b[p] !== 255) { p++; continue }
        const next = b[p + 1]
        if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) break
        p += 2
      }
      check(p > end)
      continue
    } else if (code === 0xe0) {
      check(n === 16 && b.toString('latin1', p + 2, p + 7) === 'JFIF\0' && !b[end-1] && !b[end-2])
    } else if (code === 0xe2) {
      check(n >= 16 && b.toString('latin1', p + 2, p + 14) === 'ICC_PROFILE\0')
    } else {
      if (code === 0xc4) { check(n >= 20); huffman = true }
      else if (code === 0xdb) { check(n >= 67); quant = true }
      else check(code === 0xdd && n === 4)
    }
    p = end
  }
  check(false)
}

function webp(b) {
  check(b.length >= 20 && b.toString('latin1', 0, 4) === 'RIFF')
  check(b.readUInt32LE(4) + 8 === b.length && b.toString('latin1', 8, 12) === 'WEBP')
  let canvas, frame = false, alpha = false, profile = false
  for (let p = 12; p < b.length;) {
    check(!frame && p + 8 <= b.length)
    const tag = b.toString('latin1', p, p + 4)
    const n = b.readUInt32LE(p + 4), start = p + 8
    p = start + n + n % 2
    check(n > 0 && p <= b.length && (n % 2 === 0 || !b[p - 1]))
    if (tag === 'VP8X') {
      check(start === 20 && n === 10 && (b.readUInt32LE(start) & ~0x30) === 0)
      canvas = [b.readUIntLE(start + 4, 3) + 1, b.readUIntLE(start + 7, 3) + 1]
      dimensions(...canvas)
    } else if (tag === 'ALPH') {
      check(canvas && !alpha)
      alpha = true
    } else if (tag === 'ICCP') {
      check(canvas && !profile && !alpha)
      profile = true
    } else {
      let w, h
      if (tag === 'VP8 ') {
        check(n > 10 && !(b[start] & 1) && b.readUIntBE(start + 3, 3) === 0x9d012a)
        w = b.readUInt16LE(start + 6) & 0x3fff
        h = b.readUInt16LE(start + 8) & 0x3fff
      } else {
        check(tag === 'VP8L' && !alpha && n > 5 && b[start] === 0x2f)
        const bits = b.readUInt32LE(start + 1)
        check(bits >>> 29 === 0)
        w = (bits & 0x3fff) + 1
        h = ((bits >>> 14) & 0x3fff) + 1
      }
      dimensions(w, h)
      check(!canvas || (canvas[0] === w && canvas[1] === h))
      frame = true
    }
  }
  check(frame)
}

const readers = { jpeg, png, webp }

export function assertPhotos(images) {
  check(Array.isArray(images) && images.length >= 1 && images.length <= 3,
    'Vælg mellem ét og tre billeder.')
  let total = 0
  for (const url of images) {
    check(typeof url === 'string')
    const match = /^data:image\/(jpeg|png|webp);base64,/.exec(url)
    check(match)
    const raw = url.slice(match[0].length)
    check(raw.length <= 4 * Math.ceil(4 * MiB / 3), 'Hvert foto må fylde højst 4 MiB.', 413)
    // Buffer.from alene accepterer også ugyldig eller afkortet base64.
    const b = Buffer.from(raw, 'base64')
    check(b.length > 0 && b.toString('base64') === raw)
    check(b.length <= 4 * MiB, 'Hvert foto må fylde højst 4 MiB.', 413)
    total += b.length
    check(total <= 8 * MiB, 'Billederne må tilsammen fylde højst 8 MiB.', 413)
    readers[match[1]](b)
  }
}
