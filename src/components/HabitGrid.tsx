import { useEffect, useMemo, useRef, useState } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { Check, Trash2 } from 'lucide-react'

import * as db from '../lib/db'
import { NARROW, useMediaQuery } from '../lib/useMediaQuery'
import { useApp } from '../store'
import {
  buildCalendarGrid,
  formatDayLong,
  habitStats,
  intensityLevel,
  startOfDay,
  toDayKey,
  WEEKDAY_LABELS,
  type DayKey,
} from '../lib/dates'

/**
 * Grid metrics. A phone gets bigger squares over fewer weeks: 11px is
 * fine to read with a mouse but not to hit with a thumb, and a full year
 * at thumb size is mostly horizontal scrolling.
 */
const DESKTOP = { cell: 11, gap: 3, weeks: 53 }
const PHONE = { cell: 16, gap: 4, weeks: 22 }

/** Muted enough to sit inside a document, distinct enough to tell apart. */
const PALETTE = [
  { id: 'accent', value: null, label: 'Teal' },
  { id: 'indigo', value: '#5468c4', label: 'Indigo' },
  { id: 'plum', value: '#9c5b8f', label: 'Plum' },
  { id: 'amber', value: '#c08a3e', label: 'Amber' },
  { id: 'rose', value: '#c05f5f', label: 'Rose' },
  { id: 'moss', value: '#6b8f3e', label: 'Moss' },
]

const TARGETS = [1, 2, 3, 5]

export function HabitGrid({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const habitId = node.attrs.habitId as string
  const name = node.attrs.name as string
  const target = (node.attrs.target as number) || 1
  const color = node.attrs.color as string | null

  // Read from the store rather than `editor.isEditable`: node views don't
  // re-render when editability flips, but a store subscription does.
  // Logged days live in SQLite, not the document, so logging works in
  // both modes — only the controls that rewrite the block are withheld.
  const canEdit = useApp((state) => state.mode) === 'edit'

  const isPhone = useMediaQuery(NARROW)
  const { cell, gap, weeks } = isPhone ? PHONE : DESKTOP

  const [counts, setCounts] = useState<Record<DayKey, number>>({})
  const scroller = useRef<HTMLDivElement>(null)

  // `today` is captured once per mount. Recomputing it on each render
  // would make every keystroke rebuild a 371-cell grid.
  const today = useMemo(() => startOfDay(new Date()), [])
  const todayKey = useMemo(() => toDayKey(today), [today])
  const grid = useMemo(() => buildCalendarGrid(today, weeks), [today, weeks])

  useEffect(() => {
    if (!habitId) return
    let cancelled = false

    void db.listHabitEntries(habitId).then((entries) => {
      if (!cancelled) setCounts(entries)
    })

    return () => {
      cancelled = true
    }
  }, [habitId])

  // Open on the present. A year-wide grid otherwise starts on last
  // August, which is the least interesting end of it.
  useEffect(() => {
    const element = scroller.current
    if (!element) return

    // Twice: on mount the grid may not have been laid out yet, and a
    // scrollWidth read too early clamps the jump to nothing. The second
    // pass runs once the browser has measured for real.
    const jumpToToday = () => {
      element.scrollLeft = element.scrollWidth
    }

    jumpToToday()
    const frame = requestAnimationFrame(jumpToToday)
    return () => cancelAnimationFrame(frame)
    // Re-runs when the grid is rebuilt at a different width.
  }, [weeks])

  const stats = useMemo(
    () => habitStats(counts, target, today),
    [counts, target, today],
  )

  const accent = color ?? 'var(--accent)'

  /** Cycles 0 → 1 → … → target → 0, so one control both logs and undoes. */
  const cycle = (day: DayKey) => {
    const next = (counts[day] ?? 0) + 1
    const value = next > target ? 0 : next

    setCounts((previous) => ({ ...previous, [day]: value }))
    void db.setHabitEntry(habitId, day, value)
  }

  const todayCount = counts[todayKey] ?? 0
  const todayDone = todayCount >= target

  return (
    <NodeViewWrapper>
      <div
        contentEditable={false}
        className="group my-4 rounded-lg border border-rule bg-surface/50 px-4 py-3.5 font-ui select-none"
      >
        <header className="mb-3 flex items-center gap-2">
          <input
            value={name}
            readOnly={!canEdit}
            placeholder="Name this habit"
            onChange={(event) => updateAttributes({ name: event.target.value })}
            // The editor is listening for '/' and Backspace; this input is
            // not part of the document text.
            onKeyDown={(event) => event.stopPropagation()}
            className="min-w-0 flex-1 cursor-default border-none bg-transparent text-ui-lg font-medium text-ink outline-none placeholder:text-ink-3"
          />

          {/* Not the `hidden` attribute: an author `display: flex` beats
              the user-agent `[hidden]` rule and it would stay visible. */}
          {canEdit && (
            <div className="flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  title={swatch.label}
                  onClick={() => updateAttributes({ color: swatch.value })}
                  className={`size-3.5 rounded-full border transition-transform hover:scale-110 ${
                    (color ?? null) === swatch.value
                      ? 'border-ink-2'
                      : 'border-transparent'
                  }`}
                  style={{ background: swatch.value ?? 'var(--accent)' }}
                >
                  <span className="sr-only">Use {swatch.label}</span>
                </button>
              ))}

              <select
                value={target}
                onChange={(event) =>
                  updateAttributes({ target: Number(event.target.value) })
                }
                title="Times per day"
                className="ml-1 rounded border border-rule bg-raised px-1 py-0.5 text-micro text-ink-2 outline-none"
              >
                {TARGETS.map((option) => (
                  <option key={option} value={option}>
                    {option}×/day
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={deleteNode}
                title="Remove this tracker"
                className="grid size-6 place-items-center rounded text-ink-3 hover:bg-rule hover:text-ink"
              >
                <Trash2 size={12} />
                <span className="sr-only">Remove {name}</span>
              </button>
            </div>
          )}

          {/* The keyboard path to the common action. Clicking any cell
              works too, but 371 tab stops would not be a kindness. */}
          <button
            type="button"
            onClick={() => cycle(todayKey)}
            className={`flex flex-none items-center gap-1.5 rounded-md border px-2 py-1 text-micro font-medium transition-colors ${
              todayDone
                ? 'border-transparent text-accent-ink'
                : 'border-rule text-ink-2 hover:text-ink'
            }`}
            style={todayDone ? { background: accent } : undefined}
          >
            {todayDone && <Check size={11} strokeWidth={3} />}
            {todayDone
              ? 'Done today'
              : target > 1 && todayCount > 0
                ? `${todayCount} of ${target}`
                : 'Log today'}
          </button>
        </header>

        {/* The weekday labels sit outside the scroller. Inside it they
            scroll away with the grid, which is the one part that must
            stay put for the rows to mean anything. */}
        <div className="flex gap-1.5">
          <WeekdayLabels cell={cell} gap={gap} />

          <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto pb-1">
            <MonthLabels grid={grid} cell={cell} gap={gap} />

            <div className="flex w-max" style={{ gap }}>
              {grid.weeks.map((week, column) => (
                <div key={column} className="flex flex-col" style={{ gap }}>
                  {week.map((day, row) =>
                    day === null ? (
                      <span
                        key={row}
                        style={{ width: cell, height: cell }}
                        aria-hidden
                      />
                    ) : (
                      <DayCell
                        key={row}
                        day={day}
                        count={counts[day] ?? 0}
                        target={target}
                        accent={accent}
                        cell={cell}
                        isToday={day === todayKey}
                        onClick={() => cycle(day)}
                      />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <footer className="mt-2.5 flex items-center justify-between text-micro text-ink-3">
          <span>
            {stats.current > 0 ? (
              <>
                <strong className="font-medium text-ink">
                  {stats.current}
                  {stats.current === 1 ? ' day' : ' days'}
                </strong>{' '}
                in a row
              </>
            ) : (
              'No streak yet'
            )}
            {stats.total > 0 && (
              <>
                {' · '}
                {stats.total} total · longest {stats.longest}
              </>
            )}
          </span>

          <Legend accent={accent} cell={cell} />
        </footer>
      </div>
    </NodeViewWrapper>
  )
}

interface DayCellProps {
  day: DayKey
  count: number
  target: number
  accent: string
  cell: number
  isToday: boolean
  onClick: () => void
}

function DayCell({
  day,
  count,
  target,
  accent,
  cell,
  isToday,
  onClick,
}: DayCellProps) {
  const level = intensityLevel(count, target)

  return (
    <button
      type="button"
      // Not a tab stop: the header button is the keyboard route in.
      tabIndex={-1}
      onClick={onClick}
      title={`${formatDayLong(day)} — ${count === 0 ? 'nothing logged' : `${count} of ${target}`}`}
      aria-label={`${formatDayLong(day)}, ${count} of ${target}`}
      className="rounded-[2px] transition-[background-color] duration-100 hover:ring-1 hover:ring-ink-2"
      style={{
        width: cell,
        height: cell,
        background: tintFor(level, accent),
        boxShadow: isToday ? 'inset 0 0 0 1px var(--ink-2)' : undefined,
      }}
    />
  )
}

/** Level 0 is a track, not a value — it reads as an unfilled slot. */
function tintFor(level: number, accent: string): string {
  if (level <= 0) return 'var(--rule)'
  return `color-mix(in oklab, ${accent} ${level * 25}%, var(--surface))`
}

interface MetricProps {
  cell: number
  gap: number
}

function WeekdayLabels({ cell, gap }: MetricProps) {
  return (
    // The padding matches the month-label strip, so row 0 lines up with
    // Monday rather than floating a few pixels off.
    <div className="flex flex-col pt-4 text-micro text-ink-3" style={{ gap }}>
      {WEEKDAY_LABELS.map((label, index) => (
        <span
          key={label}
          className="flex items-center leading-none"
          style={{ height: cell }}
        >
          {/* Every other row, so the labels don't crowd small cells. */}
          {index % 2 === 0 ? label : ''}
        </span>
      ))}
    </div>
  )
}

function MonthLabels({
  grid,
  cell,
  gap,
}: MetricProps & { grid: ReturnType<typeof buildCalendarGrid> }) {
  return (
    // Width is set from the grid rather than inherited: as a block inside
    // the scroller it would otherwise be only as wide as the viewport,
    // and the later months would be clipped.
    <div
      className="relative mb-1 h-3 text-micro text-ink-3"
      style={{ width: grid.weeks.length * (cell + gap) }}
    >
      {grid.monthLabels.map(({ column, label }) => (
        <span
          key={`${column}-${label}`}
          className="absolute top-0 leading-none"
          style={{ left: column * (cell + gap) }}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

function Legend({ accent, cell }: { accent: string; cell: number }) {
  return (
    <span className="flex items-center gap-1">
      Less
      {[0, 1, 2, 3, 4].map((level) => (
        <span
          key={level}
          className="rounded-[2px]"
          style={{
            width: cell - 2,
            height: cell - 2,
            background: tintFor(level, accent),
          }}
        />
      ))}
      More
    </span>
  )
}
