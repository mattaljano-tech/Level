import { db, TABLES, type TableName } from './db'

/*
 * Export/import av all data som JSON. Bilder (Blob) kodas som data-URL.
 */

const FORMAT = 'level-backup'
const VERSION = 1

interface Backup {
  format: typeof FORMAT
  version: number
  exportedAt: string
  tables: Record<string, unknown[]>
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

async function encode(value: unknown): Promise<unknown> {
  if (value instanceof Blob) return { __blob: await blobToDataUrl(value) }
  if (Array.isArray(value)) return Promise.all(value.map(encode))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = await encode(v)
    return out
  }
  return value
}

async function decode(value: unknown): Promise<unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value) && '__blob' in value) {
    const res = await fetch(String((value as { __blob: string }).__blob))
    return res.blob()
  }
  if (Array.isArray(value)) return Promise.all(value.map(decode))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = await decode(v)
    return out
  }
  return value
}

export async function exportAll(): Promise<Blob> {
  const tables: Record<string, unknown[]> = {}
  for (const name of TABLES) {
    tables[name] = (await encode(await db.table(name).toArray())) as unknown[]
  }
  const data: Backup = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tables }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export function backupFileName(date = new Date()) {
  const d = date.toISOString().slice(0, 10)
  return `level-${d}.json`
}

export async function importAll(file: File): Promise<void> {
  let parsed: Backup
  try {
    parsed = JSON.parse(await file.text()) as Backup
  } catch {
    throw new Error('Filen är inte giltig JSON.')
  }
  if (parsed?.format !== FORMAT || typeof parsed.tables !== 'object') {
    throw new Error('Filen är ingen LEVEL-export.')
  }
  if (parsed.version > VERSION) {
    throw new Error('Exporten kommer från en nyare version av appen.')
  }
  const decoded: Partial<Record<TableName, unknown[]>> = {}
  for (const name of TABLES) {
    const rows = parsed.tables[name]
    if (Array.isArray(rows)) decoded[name] = (await decode(rows)) as unknown[]
  }
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const name of TABLES) {
      await db.table(name).clear()
      const rows = decoded[name]
      if (rows?.length) await db.table(name).bulkAdd(rows)
    }
  })
}

export async function deleteAll(): Promise<void> {
  await db.delete()
  try {
    localStorage.removeItem('level.ui')
  } catch {
    /* ignoreras */
  }
}
