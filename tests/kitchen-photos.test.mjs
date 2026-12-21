import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crc32, deflateSync } from 'node:zlib'
import { assertPhotos } from '../server/kitchen/photos.mjs'

const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AEh6FP//Z'
const webp = 'data:image/webp;base64,UklGRjIAAABXRUJQVlA4ICYAAACQAQCdASoBAAEAAgA0JYgCdLoAA5gA/vd+L8UApHDnfm+x7McAAA=='
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQCFUEAAEXAI+u+VxJAAAAAElFTkSuQmCC'
const fails = (images, status = 400) => assert.throws(() => assertPhotos(images),
  e => e instanceof Error && e.status === status && !e.message.includes('base64'))
const url = (mime, b) => 'data:image/' + mime + ';base64,' + b.toString('base64')
const bytes = src => Buffer.from(src.split(',')[1], 'base64')
function chunk(tag, b) {
  const block = Buffer.alloc(b.length + 12)
  block.writeUInt32BE(b.length)
  block.write(tag, 4)
  block.set(b, 8)
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4)
  return block
}

test('Modtager én, to og tre filer inklusive JPEG, PNG og WebP', () => {
  for (const files of [[png], [jpg, webp], [png, jpg, webp]]) assert.equal(assertPhotos(files), undefined)
})
test('Afviser ugyldige antal, links, MIME og base64', () => {
  for (const images of [null, {}, [], [null], ['https://example.org'], [png, png, jpg, webp],
    [jpg.replace('jpeg', 'png')], [webp + '!'], [png + '\n'], [png.slice(0, -1)]]) fails(images)
})
test('Afviser afkortede billeder og skjulte data bag filen', () => {
  for (const [mime, src] of [['png', png], ['jpeg', jpg], ['webp', webp]]) {
    const b = bytes(src)
    for (let n = 0; n < b.length; n++) fails([url(mime, b.subarray(0, n))])
    fails([url(mime, Buffer.concat([b, Buffer.from('ekstra')]))])
  }
})
test('Afviser fejl i PNG-kontrolsum, APNG, EXIF og animeret WebP', () => {
  const b = bytes(png)
  b[30] ^= 1
  fails([url('png', b)])
  for (const tag of ['acTL', 'eXIf', 'tEXt']) {
    fails([url('png', Buffer.concat([bytes(png).subarray(0, 33), chunk(tag, Buffer.alloc(8)), bytes(png).subarray(33)]))])
  }
  const j = bytes(jpg)
  j[3] = 0xe1
  fails([url('jpeg', j)])
  const w = bytes(webp)
  w.write('ANMF', 12)
  fails([url('webp', w)])
})
test('Kontrollerer hver side, nulmål og samlet antal pixels', () => {
  for (const [w, h, status] of [[4097, 1, 413], [2048, 4000, 413], [1, 0, 400]]) {
    const j = bytes(jpg), p = j.indexOf(Buffer.from([0xff, 0xc0]))
    j.writeUInt16BE(w, p + 7)
    j.writeUInt16BE(h, p + 5)
    fails([url('jpeg', j)], status)
    const b = bytes(webp)
    b.writeUInt16LE(w, 26)
    b.writeUInt16LE(h, 28)
    fails([url('webp', b)], status)
    const f = bytes(png), header = f.subarray(16, 29)
    header.writeUInt32BE(w)
    header.writeUInt32BE(h, 4)
    fails([url('png', Buffer.concat([f.subarray(0, 8), chunk('IHDR', header), f.subarray(33)]))], status)
  }
})
test('Håndhæver 4 MiB pr. foto og 8 MiB for hele bunken', () => {
  const f = bytes(png), header = f.subarray(16, 29)
  header.writeUInt32BE(1024)
  header.writeUInt32BE(1024, 4)
  const data = chunk('IDAT', deflateSync(Buffer.alloc(1024 * (1024 * 3 + 1)), {level: 0}))
  const big = url('png', Buffer.concat([f.subarray(0, 8), chunk('IHDR', header), data, f.subarray(-12)]))
  assertPhotos([big, big])
  fails([big, big, big], 413)
  fails([url('png', Buffer.alloc(4 * 1024 * 1024 + 1))], 413)
})
