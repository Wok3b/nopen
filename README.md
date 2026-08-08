# Nopen

A local-first, block-based workspace for Windows and Arch Linux. Your
notes are one SQLite file on your own disk — no account, no sync server,
no telemetry.

Built with Tauri v2, React and TipTap. The Windows installer is about
5 MB, because it uses the webview the OS already ships rather than
bundling a browser.

## What it does

- **Block editor** — headings, bulleted/numbered lists, to-dos, quotes,
  code blocks with syntax highlighting, dividers, and links. Markdown
  shortcuts work as you type.
- **Slash menu** — press `/` on an empty line to insert any block.
- **Habit trackers** — a GitHub-style contribution grid, one square per
  day, with streaks. Click a square to log it.
- **Nested pages** — infinite depth, with an ancestry rail in the sidebar
  that highlights the path to whichever page you have open.
- **Edit and view modes** — `Ctrl+E`. View mode freezes the document but
  keeps to-dos and habit trackers interactive, so you can use a page
  without the risk of retyping it.
- **Light and dark themes**, following the system setting until you pick.

## Where your data lives

A single SQLite database:

| OS      | Path                                     |
| ------- | ---------------------------------------- |
| Windows | `%APPDATA%\com.nopen.app\nopen.db`        |
| Linux   | `~/.local/share/com.nopen.app/nopen.db`   |

To sync between machines, put that file somewhere Syncthing or a git
repo can see it. There is no sync server and nothing phones home.

## Requirements

Both platforms need [Node.js](https://nodejs.org) 20+ and
[Rust](https://rustup.rs) (stable).

**Windows** — Visual Studio Build Tools with the C++ workload, and the
WebView2 runtime (already present on Windows 11).

**Arch Linux**:

```bash
sudo pacman -S --needed base-devel webkit2gtk-4.1 libappindicator-gtk3 librsvg openssl
```

## Running it

```bash
npm install
```

```bash
npm run tauri:dev
```

The first Rust build takes a few minutes; later ones are seconds. The
frontend hot-reloads on save.

## Building a release

```bash
npm run tauri:build
```

Output lands in `src-tauri/target/release/`:

- `nopen.exe` — the standalone binary, runs with no install
- `bundle/msi/Nopen_0.1.0_x64_en-US.msi` — Windows installer
- `bundle/nsis/Nopen_0.1.0_x64-setup.exe` — Windows installer, one-click
- `bundle/appimage/` and `bundle/deb/` — the Linux equivalents

Windows bundling downloads WiX and NSIS on first run and caches them in
`%LOCALAPPDATA%\tauri`. If a download times out, the build fails after
producing a working `nopen.exe`; re-running it resumes from the cache.

The installers are unsigned, so Windows SmartScreen will warn on first
launch — "More info" then "Run anyway". Signing needs a certificate.

## Layout

```
src/
  components/     Editor, Sidebar, HabitGrid, SlashMenu
  lib/            db.ts (all SQL), types.ts, dates.ts, text.ts
  tiptap/         BlockId, HabitBlock, SlashCommand, highlight
  store.ts        App state: page tree, current page, theme, mode
  index.css       Every design token, in one block
src-tauri/
  migrations/     Schema, applied at startup
  src/lib.rs      Plugin registration
```

Two decisions worth knowing before changing things:

**A page is one ProseMirror document, not a row per block.** Every node
still carries its own block id, so blocks stay addressable for links and
future sync — but cross-block selection, undo and drag-reorder come for
free instead of being reimplemented.

**A database row is a page.** The `db_*` tables are in place for
Notion-style table/board/calendar views; nothing reads them yet.

## Not done yet

- Search — the FTS5 index is written on every save, but nothing queries
  it. No `Ctrl+K` palette.
- Markdown import/export.
- Database views (table, board, list, calendar).
- Deleting a habit tracker leaves its logged days in the database. That
  is deliberate, so undo restores your history, but nothing sweeps up
  genuinely orphaned entries.
- The Linux build is untested.
