import { create } from 'zustand'
import * as db from './lib/db'
import type { PageId, PageNode } from './lib/types'

type Theme = 'light' | 'dark'

/**
 * Edit mode types and restructures. View mode still lets you tick a
 * to-do and log a habit — those are using the page, not changing it —
 * but nothing can be typed, inserted or deleted by accident.
 */
export type Mode = 'edit' | 'view'

/** UI state that should survive a restart but doesn't belong in the database. */
interface Persisted {
  expanded: Record<PageId, boolean>
  currentId: PageId | null
  theme: Theme | null
  mode: Mode
}

const STORAGE_KEY = 'nopen.ui'

const DEFAULT_PERSISTED: Persisted = {
  expanded: {},
  currentId: null,
  theme: null,
  mode: 'edit',
}

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...DEFAULT_PERSISTED, ...JSON.parse(raw) }
  } catch {
    // Corrupt or unavailable storage is not worth failing startup over.
  }
  return DEFAULT_PERSISTED
}

function savePersisted(state: Persisted): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore quota and private-mode errors.
  }
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme
}

interface AppState {
  tree: PageNode[]
  currentId: PageId | null
  expanded: Record<PageId, boolean>
  theme: Theme
  mode: Mode
  ready: boolean

  init: () => Promise<void>
  refreshTree: () => Promise<void>
  open: (id: PageId | null) => void
  toggleExpanded: (id: PageId) => void
  expand: (ids: PageId[]) => void
  newPage: (parentId?: PageId | null) => Promise<PageId>
  rename: (id: PageId, title: string) => Promise<void>
  archive: (id: PageId) => Promise<void>
  setTheme: (theme: Theme) => void
  setMode: (mode: Mode) => void
  toggleMode: () => void
}

export const useApp = create<AppState>((set, get) => {
  const persisted = loadPersisted()

  /** Mirrors the slice of state we keep outside the database. */
  const persist = () => {
    const { expanded, currentId, theme, mode } = get()
    savePersisted({ expanded, currentId, theme, mode })
  }

  /**
   * Startup runs once, however many times it is asked for.
   *
   * Without this, two callers race: both find an empty workspace and both
   * seed a first page. React's StrictMode reproduces it every time in
   * development, but any slow first load could hit it in production too.
   */
  let startup: Promise<void> | null = null

  const runStartup = async (): Promise<void> => {
    applyTheme(get().theme)
    await get().refreshTree()

    // First run: give the workspace something to open into, so the app
    // never presents an empty window with no obvious next step.
    if (get().tree.length === 0) {
      const id = await db.createPage({ title: 'Getting started' })
      await get().refreshTree()
      set({ currentId: id })
    } else if (!get().currentId) {
      set({ currentId: get().tree[0].id })
    }

    get().expand(ancestryOf(get().tree, get().currentId))

    set({ ready: true })
    persist()
  }

  return {
    tree: [],
    currentId: persisted.currentId,
    expanded: persisted.expanded,
    theme: persisted.theme ?? systemTheme(),
    mode: persisted.mode,
    ready: false,

    init: () => {
      startup ??= runStartup()
      return startup
    },

    refreshTree: async () => {
      set({ tree: await db.listPageTree() })
    },

    open: (id) => {
      set({ currentId: id })
      // Reveal the page in the tree. Without this you can land on a page
      // three levels down and see no trace of it in the sidebar, which
      // makes the ancestry rail useless exactly when it should help.
      if (id) get().expand(ancestryOf(get().tree, id))
      persist()
    },

    toggleExpanded: (id) => {
      set((state) => ({
        expanded: { ...state.expanded, [id]: !state.expanded[id] },
      }))
      persist()
    },

    expand: (ids) => {
      if (ids.length === 0) return
      set((state) => {
        const expanded = { ...state.expanded }
        for (const id of ids) expanded[id] = true
        return { expanded }
      })
      persist()
    },

    newPage: async (parentId = null) => {
      const id = await db.createPage({ parentId })
      await get().refreshTree()
      // A new child is useless if its parent stays collapsed.
      if (parentId) get().expand([parentId])
      set({ currentId: id })
      persist()
      return id
    },

    rename: async (id, title) => {
      await db.renamePage(id, title)
      await get().refreshTree()
    },

    archive: async (id) => {
      await db.archivePage(id)
      await get().refreshTree()

      // Don't leave the editor pointed at a page that is now in the trash.
      if (get().currentId === id) {
        set({ currentId: get().tree[0]?.id ?? null })
        persist()
      }
    },

    setTheme: (theme) => {
      applyTheme(theme)
      set({ theme })
      persist()
    },

    setMode: (mode) => {
      set({ mode })
      persist()
    },

    toggleMode: () => {
      get().setMode(get().mode === 'edit' ? 'view' : 'edit')
    },
  }
})

/** Ids from the root down to `id`, inclusive. Drives the ancestry rail. */
export function ancestryOf(tree: PageNode[], id: PageId | null): PageId[] {
  if (!id) return []

  const walk = (nodes: PageNode[], trail: PageId[]): PageId[] | null => {
    for (const node of nodes) {
      const next = [...trail, node.id]
      if (node.id === id) return next

      const found = walk(node.children, next)
      if (found) return found
    }
    return null
  }

  return walk(tree, []) ?? []
}

/** Looks up a single node in the tree. */
export function findNode(tree: PageNode[], id: PageId): PageNode | null {
  for (const node of tree) {
    if (node.id === id) return node
    const found = findNode(node.children, id)
    if (found) return found
  }
  return null
}
