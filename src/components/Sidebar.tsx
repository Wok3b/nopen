import { useMemo } from 'react'
import {
  ChevronRight,
  FileText,
  Moon,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react'
import { ancestryOf, useApp } from '../store'
import type { PageId, PageNode } from '../lib/types'

interface SidebarProps {
  /** Drawer state. Ignored at desktop widths, where it is always shown. */
  isOpen: boolean
  /** Called after picking a page, so the drawer gets out of the way. */
  onNavigate: () => void
}

export function Sidebar({ isOpen, onNavigate }: SidebarProps) {
  const tree = useApp((state) => state.tree)
  const currentId = useApp((state) => state.currentId)
  const expanded = useApp((state) => state.expanded)
  const theme = useApp((state) => state.theme)
  const open = useApp((state) => state.open)
  const toggleExpanded = useApp((state) => state.toggleExpanded)
  const newPage = useApp((state) => state.newPage)
  const archive = useApp((state) => state.archive)
  const setTheme = useApp((state) => state.setTheme)

  // Every id from the root down to the open page. The rails read this to
  // decide which of them are on the path.
  const ancestry = useMemo(() => ancestryOf(tree, currentId), [tree, currentId])

  return (
    <aside
      data-open={isOpen}
      className="drawer app-chrome pt-safe pb-safe flex flex-none flex-col bg-surface"
    >
      <header className="flex items-center justify-between px-3 py-3">
        <span className="font-ui text-ui-lg font-semibold tracking-tight text-ink">
          Nopen
        </span>
        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
          className="grid size-6 place-items-center rounded text-ink-3 transition-colors hover:bg-rule hover:text-ink"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          <span className="sr-only">
            {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          </span>
        </button>
      </header>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {tree.map((node) => (
          <TreeItem
            key={node.id}
            node={node}
            ancestry={ancestry}
            currentId={currentId}
            expanded={expanded}
            onOpen={(id) => {
              open(id)
              onNavigate()
            }}
            onToggle={toggleExpanded}
            onAddChild={(id) => void newPage(id)}
            onArchive={(id) => void archive(id)}
          />
        ))}
      </nav>

      <footer className="px-2 pt-1 pb-2">
        <button
          type="button"
          onClick={() => void newPage(null)}
          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1.5 text-ink-2 transition-colors hover:bg-rule hover:text-ink"
        >
          <Plus size={14} />
          New page
        </button>
      </footer>
    </aside>
  )
}

interface TreeItemProps {
  node: PageNode
  ancestry: PageId[]
  currentId: PageId | null
  expanded: Record<PageId, boolean>
  onOpen: (id: PageId) => void
  onToggle: (id: PageId) => void
  onAddChild: (id: PageId) => void
  onArchive: (id: PageId) => void
}

function TreeItem({
  node,
  ancestry,
  currentId,
  expanded,
  onOpen,
  onToggle,
  onAddChild,
  onArchive,
}: TreeItemProps) {
  const hasChildren = node.children.length > 0
  const isOpen = hasChildren && expanded[node.id] === true
  const isCurrent = node.id === currentId
  // On the path means: the open page is this one, or lives beneath it.
  const onPath = ancestry.includes(node.id)

  return (
    <div>
      <div
        className={`group flex items-center gap-0.5 rounded px-1 py-[3px] transition-colors ${
          isCurrent ? 'bg-accent-soft' : 'hover:bg-rule'
        }`}
      >
        <button
          type="button"
          onClick={() => hasChildren && onToggle(node.id)}
          tabIndex={hasChildren ? 0 : -1}
          aria-label={hasChildren ? (isOpen ? 'Collapse' : 'Expand') : undefined}
          aria-expanded={hasChildren ? isOpen : undefined}
          className={`grid size-4 flex-none place-items-center rounded text-ink-3 ${
            hasChildren ? 'hover:bg-rule-strong hover:text-ink' : 'invisible'
          }`}
        >
          <ChevronRight
            size={12}
            className={`transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={() => onOpen(node.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 py-px text-left"
        >
          <span className="flex size-4 flex-none items-center justify-center text-ink-3">
            {node.icon ? (
              <span className="text-[13px] leading-none">{node.icon}</span>
            ) : (
              <FileText size={13} strokeWidth={1.75} />
            )}
          </span>

          <span
            className={`truncate ${
              isCurrent
                ? 'font-medium text-ink'
                : onPath
                  ? 'text-ink'
                  : 'text-ink-2'
            }`}
          >
            {node.title || 'Untitled'}
          </span>
        </button>

        {/* Row actions stay hidden until the row is hovered or focused, so
            the tree reads as a list of names rather than a toolbar. */}
        <span className="hover-reveal flex flex-none items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => onAddChild(node.id)}
            title="Add a page inside"
            className="tap grid size-5 place-items-center rounded text-ink-3 hover:bg-rule-strong hover:text-ink"
          >
            <Plus size={12} />
            <span className="sr-only">Add a page inside {node.title || 'Untitled'}</span>
          </button>
          <button
            type="button"
            onClick={() => onArchive(node.id)}
            title="Move to trash"
            className="tap grid size-5 place-items-center rounded text-ink-3 hover:bg-rule-strong hover:text-ink"
          >
            <Trash2 size={12} />
            <span className="sr-only">Move {node.title || 'Untitled'} to trash</span>
          </button>
        </span>
      </div>

      {isOpen && (
        // The ancestry rail: one hairline per nesting level, drawn in the
        // accent when the open page is somewhere below it. Depth is the
        // thing a page tree normally hides, so it gets drawn.
        <div className="relative ml-[15px] pl-[9px]">
          <span className={`rail ${onPath ? 'rail-active' : ''}`} aria-hidden />

          {node.children.map((child) => (
            <TreeItem
              key={child.id}
              node={child}
              ancestry={ancestry}
              currentId={currentId}
              expanded={expanded}
              onOpen={onOpen}
              onToggle={onToggle}
              onAddChild={onAddChild}
              onArchive={onArchive}
            />
          ))}
        </div>
      )}
    </div>
  )
}
