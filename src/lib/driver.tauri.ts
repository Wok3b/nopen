import Database from '@tauri-apps/plugin-sql'
import type { SqlDriver } from './driver'

/**
 * Desktop storage. The database file lives in the OS app-data directory
 * and is created and migrated by the Rust side at startup, so there is
 * nothing to set up here.
 */
export async function createTauriDriver(): Promise<SqlDriver> {
  const database = await Database.load('sqlite:nopen.db')

  return {
    select: <Result,>(sql: string, params: unknown[] = []) =>
      database.select<Result>(sql, params),
    execute: async (sql, params = []) => {
      await database.execute(sql, params)
    },
    // Every statement is already durable; nothing is held back.
    flush: async () => {},
  }
}
