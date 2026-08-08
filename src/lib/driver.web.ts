import sqlite3InitModule, {
  type Database,
  type Sqlite3Static,
} from '@sqlite.org/sqlite-wasm'

import type { SqlDriver } from './driver'
import initSql from '../../src-tauri/migrations/0001_init.sql?raw'
import habitsSql from '../../src-tauri/migrations/0002_habits.sql?raw'

/**
 * Browser storage.
 *
 * The same SQLite that runs on the desktop, compiled to WASM. The
 * database lives in memory and its bytes are written to IndexedDB after
 * every change, which keeps the whole thing working on any static host —
 * OPFS would be tidier but needs cross-origin isolation headers, and a
 * notes app should not require special hosting.
 *
 * The migration files are the ones Rust compiles in, imported directly,
 * so the two platforms cannot drift apart.
 */

/** Index into this array is the schema version, matching src/lib.rs. */
const MIGRATIONS = [initSql, habitsSql]

const DB_NAME = 'nopen'
const STORE = 'files'
const KEY = 'nopen.db'

/** How long to coalesce writes before serialising the database. */
const PERSIST_DELAY = 400

// ── IndexedDB, just enough of it ──────────────────────────────────────

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function idbGet(): Promise<Uint8Array | null> {
  const idb = await openIdb()
  return new Promise((resolve, reject) => {
    const request = idb.transaction(STORE, 'readonly').objectStore(STORE).get(KEY)
    request.onsuccess = () => resolve((request.result as Uint8Array) ?? null)
    request.onerror = () => reject(request.error)
  })
}

async function idbPut(bytes: Uint8Array): Promise<void> {
  const idb = await openIdb()
  return new Promise((resolve, reject) => {
    const transaction = idb.transaction(STORE, 'readwrite')
    transaction.objectStore(STORE).put(bytes, KEY)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}

// ── Driver ────────────────────────────────────────────────────────────

/** What SQLite will accept as a bound value. */
type Bindable = string | number | bigint | boolean | Uint8Array | null

/** `['a', 1]` → `{ $1: 'a', $2: 1 }`, matching the `$n` style db.ts writes. */
function toBindings(params: unknown[]): Record<string, Bindable> {
  const bindings: Record<string, Bindable> = {}
  params.forEach((value, index) => {
    // undefined would bind as NULL anyway; being explicit keeps the type
    // honest rather than widening it to unknown.
    bindings[`$${index + 1}`] = (value ?? null) as Bindable
  })
  return bindings
}

function restore(
  sqlite3: Sqlite3Static,
  database: Database,
  bytes: Uint8Array,
): void {
  const pointer = sqlite3.wasm.allocFromTypedArray(bytes)
  const result = sqlite3.capi.sqlite3_deserialize(
    database,
    'main',
    pointer,
    bytes.length,
    bytes.length,
    sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
      sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE,
  )
  sqlite3.oo1.DB.checkRc(database, result)
}

function migrate(database: Database): void {
  const applied = Number(database.selectValue('PRAGMA user_version') ?? 0)

  for (let version = applied; version < MIGRATIONS.length; version += 1) {
    database.exec(MIGRATIONS[version])
    // A pragma can't be parameterised, and the value is a loop index.
    database.exec(`PRAGMA user_version = ${version + 1}`)
  }
}

export async function createWebDriver(): Promise<SqlDriver> {
  const sqlite3 = await sqlite3InitModule()
  const database = new sqlite3.oo1.DB()

  const saved = await idbGet()
  if (saved && saved.byteLength > 0) restore(sqlite3, database, saved)

  // Foreign keys are off by default and the schema leans on cascades.
  database.exec('PRAGMA foreign_keys = ON')
  migrate(database)

  let timer: ReturnType<typeof setTimeout> | null = null
  let writing: Promise<void> = Promise.resolve()

  const persistNow = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    const bytes = sqlite3.capi.sqlite3_js_db_export(database)
    writing = writing.then(() => idbPut(bytes)).catch(() => {})
    return writing
  }

  const schedulePersist = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(persistNow, PERSIST_DELAY)
  }

  // iOS suspends and kills backgrounded tabs without warning, and
  // pagehide is the last event that reliably fires.
  const flushOnHide = () => {
    if (document.visibilityState === 'hidden') void persistNow()
  }
  document.addEventListener('visibilitychange', flushOnHide)
  window.addEventListener('pagehide', () => void persistNow())

  if (saved === null) await persistNow()

  return {
    select: async <Result,>(sql: string, params: unknown[] = []) =>
      database.exec({
        sql,
        bind: toBindings(params),
        rowMode: 'object',
        returnValue: 'resultRows',
      }) as Result,

    execute: async (sql, params = []) => {
      database.exec({ sql, bind: toBindings(params) })
      schedulePersist()
    },

    flush: async () => {
      await persistNow()
    },
  }
}
