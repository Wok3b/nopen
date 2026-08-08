import { useEffect, useMemo } from 'react'
import { ChevronRight, Eye, Pencil, Plus } from 'lucide-react'
import { Editor } from './components/Editor'
import { Sidebar } from './components/Sidebar'
import { revealWindow } from './lib/window'
import { ancestryOf, findNode, useApp, type Mode } from './store'

export default function App() {
  const ready = useApp((state) => state.ready)
  const currentId = useApp((state) => state.currentId)
  const init = useApp((state) => state.init)

  useEffect(() => {
    void init()
  }, [init])

  // The window is hidden until there is something worth looking at.
  useEffect(() => {
    if (ready) void revealWindow()
  }, [ready])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') {
        event.preventDefault()
        useApp.getState().toggleMode()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!ready) return <Splash />

  return (
    <div className="flex h-full">
      <Sidebar />

      <main className="flex min-w-0 flex-1 flex-col border-l border-rule">
        <Breadcrumb />
        {currentId ? (
          <Editor key={currentId} pageId={currentId} />
        ) : (
          <EmptyWorkspace />
        )}
      </main>
    </div>
  )
}

/** The horizontal half of the location cue the sidebar rail draws vertically. */
function Breadcrumb() {
  const tree = useApp((state) => state.tree)
  const currentId = useApp((state) => state.currentId)
  const open = useApp((state) => state.open)

  const crumbs = useMemo(() => {
    return ancestryOf(tree, currentId)
      .map((id) => findNode(tree, id))
      .filter((node) => node !== null)
  }, [tree, currentId])

  return (
    <header className="app-chrome flex h-10 flex-none items-center gap-0.5 px-4 text-ink-3">
      <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {crumbs.map((node, index) => {
          const isLast = index === crumbs.length - 1

          return (
            <span key={node.id} className="flex flex-none items-center gap-0.5">
              {index > 0 && <ChevronRight size={12} className="text-ink-3" />}
              <button
                type="button"
                onClick={() => open(node.id)}
                className={`max-w-[14rem] truncate rounded px-1.5 py-0.5 transition-colors hover:bg-surface ${
                  isLast ? 'text-ink' : 'text-ink-2'
                }`}
              >
                {node.icon && <span className="mr-1">{node.icon}</span>}
                {node.title || 'Untitled'}
              </button>
            </span>
          )
        })}
      </div>

      <ModeToggle />
    </header>
  )
}

/**
 * Edit or view. A segmented control rather than one toggling button,
 * because which mode you are in matters more than what pressing it does.
 */
function ModeToggle() {
  const mode = useApp((state) => state.mode)
  const setMode = useApp((state) => state.setMode)

  const options: { value: Mode; label: string; icon: typeof Eye }[] = [
    { value: 'edit', label: 'Edit', icon: Pencil },
    { value: 'view', label: 'View', icon: Eye },
  ]

  return (
    <div
      role="group"
      aria-label="Page mode"
      title="Switch mode (Ctrl+E)"
      className="ml-3 flex flex-none items-center gap-0.5 rounded-md border border-rule p-0.5"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const isActive = mode === value

        return (
          <button
            key={value}
            type="button"
            aria-pressed={isActive}
            onClick={() => setMode(value)}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-micro font-medium transition-colors ${
              isActive
                ? 'bg-accent-soft text-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            <Icon size={11} strokeWidth={2.25} aria-hidden />
            {label}
          </button>
        )
      })}
    </div>
  )
}

function Splash() {
  return (
    <div className="grid h-full place-items-center text-ink-3">
      <span className="font-doc text-lg">Nopen</span>
    </div>
  )
}

/**
 * Only reachable by trashing every page. An empty screen should hand you
 * the next action rather than describe the emptiness.
 */
function EmptyWorkspace() {
  const newPage = useApp((state) => state.newPage)

  return (
    <div className="grid flex-1 place-items-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="max-w-xs font-doc text-lg text-ink-2">
          Nothing here yet.
        </p>
        <button
          type="button"
          onClick={() => void newPage(null)}
          className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 font-medium text-accent-ink transition-opacity hover:opacity-90"
        >
          <Plus size={14} />
          New page
        </button>
      </div>
    </div>
  )
}
