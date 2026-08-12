import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns3,
  PanelTop,
  Rows3,
  Trash2,
  type LucideIcon,
} from 'lucide-react'

interface Props {
  editor: Editor | null
  editable: boolean
}

const BAR_HEIGHT = 38
const GAP = 8
/** Minimum breathing room between the bar and the window edge. */
const EDGE = 8
/** Tailwind's `md`, below which the bar goes full width. */
const PHONE_WIDTH = 768

/**
 * Row and column controls, shown while the caret is inside a table.
 *
 * Anchored to the table rather than the caret: the operations act on the
 * whole row or column, so a bar that hops between cells would suggest
 * otherwise. It only exists in edit mode, since every action here
 * rewrites the document.
 */
export function TableToolbar({ editor, editable }: Props) {
  const [box, setBox] = useState<{ top: number; left: number } | null>(null)
  const barRef = useRef<HTMLDivElement>(null)

  const reposition = useCallback(() => {
    if (!editor || !editable || !editor.isActive('table')) {
      setBox(null)
      return
    }

    // Walk out of the text node the caret sits in to find the table.
    const found = editor.view.domAtPos(editor.state.selection.from).node
    const element =
      found.nodeType === Node.TEXT_NODE ? found.parentElement : (found as HTMLElement)
    const table = element?.closest('table')

    if (!table) {
      setBox(null)
      return
    }

    const rect = table.getBoundingClientRect()
    // Above the table, unless that would put it off the top of the window.
    const above = rect.top - BAR_HEIGHT - GAP
    const top = above > 8 ? above : rect.bottom + GAP

    // Width is read here rather than from a media-query subscription:
    // this runs on every scroll, selection and resize anyway, so it is
    // always current, and there is no stale closure to go wrong.
    if (window.innerWidth < PHONE_WIDTH) {
      // Eight touch-sized targets are wider than a phone screen, so the
      // bar spans the viewport and scrolls instead of tracking the table.
      setBox({ top, left: EDGE })
      return
    }

    // Keep the whole bar on screen for a table sitting near the right
    // edge. Width is only known once it has rendered, so the first pass
    // may be unclamped; the next selection or scroll event corrects it.
    const width = barRef.current?.offsetWidth ?? 0
    const furthestLeft = Math.max(EDGE, window.innerWidth - EDGE - width)

    setBox({ top, left: Math.min(Math.max(EDGE, rect.left), furthestLeft) })
  }, [editor, editable])

  useEffect(() => {
    if (!editor) return

    reposition()
    editor.on('selectionUpdate', reposition)
    editor.on('transaction', reposition)
    // Capture phase: the document scrolls in an inner container, and a
    // bubbling listener on window never sees it.
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)

    // A resize event is not guaranteed for every layout change — an
    // orientation change or the on-screen keyboard opening can resize the
    // viewport without one, which would strand the bar off screen until
    // the next tap. Observing the element itself catches all of them.
    const observer = new ResizeObserver(reposition)
    observer.observe(document.documentElement)

    return () => {
      editor.off('selectionUpdate', reposition)
      editor.off('transaction', reposition)
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
      observer.disconnect()
    }
  }, [editor, reposition])

  if (!editor || !box) return null

  const actions: {
    icon: LucideIcon
    label: string
    run: () => void
    danger?: boolean
    divide?: boolean
  }[] = [
    {
      icon: ArrowUpToLine,
      label: 'Insert row above',
      run: () => editor.chain().focus().addRowBefore().run(),
    },
    {
      icon: ArrowDownToLine,
      label: 'Insert row below',
      run: () => editor.chain().focus().addRowAfter().run(),
    },
    {
      icon: Rows3,
      label: 'Delete row',
      run: () => editor.chain().focus().deleteRow().run(),
      danger: true,
    },
    {
      icon: ArrowLeftToLine,
      label: 'Insert column left',
      run: () => editor.chain().focus().addColumnBefore().run(),
      divide: true,
    },
    {
      icon: ArrowRightToLine,
      label: 'Insert column right',
      run: () => editor.chain().focus().addColumnAfter().run(),
    },
    {
      icon: Columns3,
      label: 'Delete column',
      run: () => editor.chain().focus().deleteColumn().run(),
      danger: true,
    },
    {
      icon: PanelTop,
      label: 'Toggle header row',
      run: () => editor.chain().focus().toggleHeaderRow().run(),
      divide: true,
    },
    {
      icon: Trash2,
      label: 'Delete table',
      run: () => editor.chain().focus().deleteTable().run(),
      danger: true,
    },
  ]

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Table"
      className="fixed z-30 flex items-center gap-0.5 overflow-x-auto rounded-lg border border-rule bg-raised p-1"
      style={{
        top: box.top,
        left: box.left,
        // Never wider than the window; the contents scroll instead.
        maxWidth: `calc(100vw - ${EDGE * 2}px)`,
        boxShadow: 'var(--shadow-menu)',
      }}
    >
      {actions.map(({ icon: Icon, label, run, danger, divide }) => (
        <span key={label} className="flex flex-none items-center">
          {divide && <span className="mx-1 h-5 w-px bg-rule" aria-hidden />}
          <button
            type="button"
            title={label}
            // mousedown would move the caret out of the table before the
            // command runs, and every one of these acts on the selection.
            onMouseDown={(event) => event.preventDefault()}
            onClick={run}
            className={`tap grid size-7 place-items-center rounded transition-colors hover:bg-surface ${
              danger ? 'text-ink-3 hover:text-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Icon size={14} strokeWidth={2} aria-hidden />
            <span className="sr-only">{label}</span>
          </button>
        </span>
      ))}
    </div>
  )
}
