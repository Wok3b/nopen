# Nopen

A local-first, block-based workspace for Windows and Arch Linux. Your
notes are one SQLite file on your own disk. No account, no sync server,
no telemetry.

Built with Tauri v2, React and TipTap. The Windows installer is about
5 MB, because it uses the webview the OS already ships rather than
bundling a browser.

![The editor, with the page tree on the left](docs/screenshots/editor.png)

Documents are set in a serif at reading size, because this is a place to
write rather than a form to fill in. The rail in the sidebar marks the
path to whichever page is open.

![A table, with the block reference above it](docs/screenshots/tables.png)

Tables have resizable columns and a toolbar for rows and columns. Code
blocks are highlighted from the same palette as everything else, so they
sit inside the document rather than looking pasted in.

![Two habit trackers, one square per day](docs/screenshots/habits.png)

Habit trackers are a year of days, one square each. Click a square to log
it. They stay interactive in view mode, when the rest of the page is
frozen.

## What it does

- **Block editor**: headings, bulleted/numbered lists, to-dos, quotes,
  code blocks with syntax highlighting, dividers, and links. Markdown
  shortcuts work as you type.
- **Slash menu**: press `/` on an empty line to insert any block.
- **Habit trackers**: a GitHub-style contribution grid, one square per
  day, with streaks. Click a square to log it.
- **Nested pages**: infinite depth, with an ancestry rail in the sidebar
  that highlights the path to whichever page you have open.
- **Edit and view modes**: `Ctrl+E`. View mode freezes the document but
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

**Windows**: Visual Studio Build Tools with the C++ workload, and the
WebView2 runtime (already present on Windows 11).

**Arch Linux**:

```bash
sudo pacman -S --needed base-devel webkit2gtk-4.1 libayatana-appindicator librsvg openssl gdk-pixbuf2
```

`.github/workflows/arch.yml` builds this in an `archlinux:base-devel`
container on every push, producing both a bare binary and an AppImage, so
you can check a Linux build without an Arch machine to hand. Download
either from the run's artifacts under the Actions tab.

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

- `nopen.exe`: the standalone binary, runs with no install
- `bundle/msi/Nopen_0.1.0_x64_en-US.msi`: Windows installer
- `bundle/nsis/Nopen_0.1.0_x64-setup.exe`: Windows installer, one-click
- `bundle/appimage/` and `bundle/deb/`: the Linux equivalents

Windows bundling downloads WiX and NSIS on first run and caches them in
`%LOCALAPPDATA%\tauri`. If a download times out, the build fails after
producing a working `nopen.exe`; re-running it resumes from the cache.

The installers are unsigned, so Windows SmartScreen will warn on first
launch. Choose "More info", then "Run anyway". Signing needs a
certificate.

## On a phone

The same app runs as an installable web app. There is no separate
codebase: storage goes through a driver seam
([src/lib/driver.ts](src/lib/driver.ts)), using `tauri-plugin-sql`
against a file on the desktop and SQLite compiled to WASM persisted to
IndexedDB in a browser. Both run the same schema and the same statements.

Deploy it and open the URL on your phone:

1. Push this repo to GitHub.
2. Settings → Pages → Source → **GitHub Actions**.
3. Run the **Pages** workflow. It prints a `https://<you>.github.io/<repo>/` URL.
4. Open that on the iPhone, then Share → **Add to Home Screen**.

It then launches without Safari's chrome, works offline, and keeps its
data on the device. HTTPS is required. A `http://192.168.x.x` address
from your PC is not a secure context, so the service worker will not
register and it stays an ordinary bookmark.

Below 768px the layout switches: the sidebar becomes a drawer, tap
targets grow to 44px, habit squares grow from 11px to 16px over 22 weeks
instead of 53, and a **+** button replaces the `/` shortcut for inserting
blocks.

**Its data is separate from the desktop app's.** Browser storage is a
different box from `%APPDATA%`. There is no sync yet.

## Native iOS

`.github/workflows/ios.yml` builds an `.ipa` on a macOS runner, because
Xcode exists nowhere else. That part cannot be done from Windows.

Compiling is the easy half. iOS refuses to launch an app that is not
signed with a provisioning profile listing your device, so pick one:

- **Free Apple ID**: the workflow's default unsigned `.ipa`, signed on
  your PC with [Sideloadly](https://sideloadly.io) or AltStore. Expires
  after 7 days; AltStore can refresh it over Wi-Fi.
- **Apple Developer, $99/yr**: set `APPLE_CERTIFICATE`,
  `APPLE_CERTIFICATE_PASSWORD`, `APPLE_PROVISIONING_PROFILE` and
  `APPLE_TEAM_ID` as repository secrets and run the workflow with
  *signed* checked. Valid for a year.

That workflow has never been run. It was written on a Windows machine
and will need a round of iteration.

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
future sync, but cross-block selection, undo and drag-reorder come for
free instead of being reimplemented.

**A database row is a page.** The `db_*` tables are in place for
Notion-style table/board/calendar views; nothing reads them yet.

## Not done yet

- Search: the FTS5 index is written on every save, but nothing queries
  it. No `Ctrl+K` palette.
- Markdown import/export.
- Database views (table, board, list, calendar).
- Deleting a habit tracker leaves its logged days in the database. That
  is deliberate, so undo restores your history, but nothing sweeps up
  genuinely orphaned entries.
- The Linux build compiles and bundles in CI but has not been run on real
  hardware, so nothing is known about how it behaves once launched.
