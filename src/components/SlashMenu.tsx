import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SlashState } from '../tiptap/SlashCommand'
import type { SlashItem } from '../tiptap/slashItems'

const MENU_WIDTH = 272
const MENU_MAX_HEIGHT = 330
const CARET_GAP = 6

interface Props {
  state: SlashState
  selected: number
  onHover: (index: number) => void
  onSelect: (item: SlashItem) => void
}

/**
 * The block menu. Presentational only — the selected index and every key
 * press are owned by the editor, because ProseMirror sees the keyboard
 * first and decides what reaches React.
 */
export function SlashMenu({ state, selected, onHover, onSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  })

  // Positioned against the caret, flipping above it when there isn't room
  // below. Measured in a layout effect so it never paints in the wrong spot.
  useLayoutEffect(() => {
    const rect = state.rect
    if (!rect) return

    const spaceBelow = window.innerHeight - rect.bottom
    const flip = spaceBelow < MENU_MAX_HEIGHT + CARET_GAP

    setPlacement({
      top: flip
        ? Math.max(8, rect.top - MENU_MAX_HEIGHT - CARET_GAP)
        : rect.bottom + CARET_GAP,
      left: Math.min(rect.left, window.innerWidth - MENU_WIDTH - 12),
    })
  }, [state.rect])

  // Keep the highlighted row in view while arrowing through the list.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  if (state.items.length === 0) {
    return (
      <div
        className="fixed z-50 rounded-lg border border-rule bg-raised px-3 py-2.5 text-ink-2"
        style={{ top: placement.top, left: placement.left, width: MENU_WIDTH, boxShadow: 'var(--shadow-menu)' }}
      >
        No blocks match “{state.query}”
      </div>
    )
  }

  // Group headings only make sense on the full list; once you're
  // filtering, ranking order matters more than category.
  const grouped = state.query.trim() === ''

  let flatIndex = -1
  let lastGroup = ''

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Insert block"
      className="fixed z-50 overflow-y-auto rounded-lg border border-rule bg-raised p-1"
      style={{
        top: placement.top,
        left: placement.left,
        width: MENU_WIDTH,
        maxHeight: MENU_MAX_HEIGHT,
        boxShadow: 'var(--shadow-menu)',
      }}
    >
      {state.items.map((item) => {
        flatIndex += 1
        const index = flatIndex
        const isSelected = index === selected
        const showHeading = grouped && item.group !== lastGroup
        if (showHeading) lastGroup = item.group

        const Icon = item.icon

        return (
          <div key={item.id}>
            {showHeading && (
              <div className="px-2 pt-2 pb-1 text-micro font-medium uppercase tracking-wider text-ink-3">
                {item.group}
              </div>
            )}

            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              data-selected={isSelected}
              onMouseEnter={() => onHover(index)}
              // mousedown, not click: the editor must not lose the caret
              // before the command runs.
              onMouseDown={(event) => {
                event.preventDefault()
                onSelect(item)
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                isSelected ? 'bg-accent-soft' : 'bg-transparent'
              }`}
            >
              <span
                className={`flex size-6 flex-none items-center justify-center rounded border ${
                  isSelected
                    ? 'border-accent/30 text-accent'
                    : 'border-rule text-ink-2'
                }`}
              >
                <Icon size={13} strokeWidth={2} aria-hidden />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-ink">
                  {item.label}
                </span>
                <span className="block truncate text-micro text-ink-3">
                  {item.hint}
                </span>
              </span>
            </button>
          </div>
        )
      })}
    </div>
  )
}
