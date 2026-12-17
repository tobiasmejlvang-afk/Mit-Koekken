import { createHash, timingSafeEqual, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isObject, Problem } from './common.mjs'

const digest = value => createHash('sha256').update(value, 'utf8').digest()
export function sameSecret(expected, supplied) {
  return typeof supplied === 'string' && supplied.length > 0 && timingSafeEqual(digest(expected), digest(supplied))
}

function validSnapshot(data) {
  return isObject(data) && data.version === 1 && Array.isArray(data.recipes) && Array.isArray(data.stock)
}

export function snapshotStore(directory) {
  const file = path.join(directory, 'state.json')
  const history = path.join(directory, 'previous.json')
  const lock = path.join(directory, 'writing.lock')

  async function current() {
    try {
      const record = JSON.parse(await readFile(file, 'utf8'))
      if (!Number.isSafeInteger(record.revision) || record.revision < 1 || !validSnapshot(record.data)) throw new Error()
      return record
    } catch (error) {
      if (error.code === 'ENOENT') return { revision: 0, data: null }
      throw new Problem(500, 'Serverens kopi kan ikke læses. Den er bevaret. Kontrollér filen før næste forsøg.')
    }
  }

  async function replace(target, data) {
    const temp = path.join(directory, randomUUID() + '.tmp')
    try {
      await writeFile(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600, flush: true })
      await rename(temp, target)
    } finally { await unlink(temp).catch(() => {}) }
  }

  async function commit({ revision, data }) {
    if (!Number.isSafeInteger(revision) || revision < 0 || !validSnapshot(data)) {
      throw new Problem(400, 'Kontrollér kopi og version inden synkronisering.')
    }
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const guard = await open(lock, 'wx', 0o600).catch(error => {
      if (error.code === 'EEXIST') throw new Problem(423, 'En anden synkronisering er i gang. Prøv igen om lidt.')
      throw error
    })
    try {
      const old = await current()
      if (old.revision !== revision) return { ...old, error: 'Der er en nyere kopi på serveren. Sammenlign ændringerne først.' }
      if (old.data) await replace(history, old)
      await replace(file, { revision: revision + 1, data })
      return { revision: revision + 1 }
    } finally {
      await guard.close()
      await unlink(lock)
    }
  }

  // Serialise simultaneous requests in this instance. A second process can
  // never race the check-and-replace because the lock is opened exclusively.
  let tail = Promise.resolve()
  function update(payload) {
    const result = tail.then(() => commit(payload))
    tail = result.then(() => undefined, () => undefined)
    return result
  }
  return { current, update }
}
