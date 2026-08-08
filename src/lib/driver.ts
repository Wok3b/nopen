/**
 * The seam between the app's SQL and whatever is actually storing it.
 *
 * Desktop runs the queries through tauri-plugin-sql against a real file.
 * The browser runs the identical SQL through SQLite compiled to WASM,
 * persisting the database to IndexedDB. Same schema, same statements —
 * only the transport differs, so db.ts never has to know where it is.
 */
export interface SqlDriver {
  /** `Result` is the whole row array, matching tauri-plugin-sql's shape. */
  select<Result>(sql: string, params?: unknown[]): Promise<Result>
  execute(sql: string, params?: unknown[]): Promise<void>
  /** Writes anything still buffered. The web driver debounces; Tauri doesn't. */
  flush(): Promise<void>
}

/**
 * True when running inside the Tauri shell.
 *
 * Checked at runtime rather than through a build flag, so one bundle can
 * serve both — the desktop app loads the same JavaScript the web build
 * does.
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

let driver: Promise<SqlDriver> | null = null

/** Resolves the driver once, then hands back the same one. */
export function getDriver(): Promise<SqlDriver> {
  driver ??= isTauri()
    ? import('./driver.tauri').then((module) => module.createTauriDriver())
    : import('./driver.web').then((module) => module.createWebDriver())

  return driver
}
