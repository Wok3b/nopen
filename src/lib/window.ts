import { getCurrentWindow } from '@tauri-apps/api/window'

let revealed = false

/**
 * Shows the window.
 *
 * It is created hidden (see tauri.conf.json) because the webview paints
 * white before the app's first frame, which reads as a flash on every
 * launch — and a bright one if you use the dark theme.
 */
export async function revealWindow(): Promise<void> {
  if (revealed) return
  revealed = true

  try {
    const window = getCurrentWindow()
    await window.show()
    await window.setFocus()
  } catch {
    // Running outside Tauri (plain browser); there is nothing to show.
  }
}
