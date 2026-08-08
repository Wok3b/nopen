/**
 * Calendar maths for the habit grid.
 *
 * Everything here works in local time. Days are identified by a
 * 'YYYY-MM-DD' string rather than a timestamp, so a habit logged late at
 * night lands on the day you actually did it.
 */

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** Weeks start on Monday, so a weekend reads as one block. */
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export type DayKey = string

export function startOfDay(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  // setDate handles month ends and daylight saving; arithmetic on the
  // epoch value does not.
  copy.setDate(copy.getDate() + days)
  return copy
}

export function toDayKey(date: Date): DayKey {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function fromDayKey(key: DayKey): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Monday is 0. */
function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

export function formatDayLong(key: DayKey): string {
  return fromDayKey(key).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export interface CalendarGrid {
  /** `weeks[column][row]`, row 0 being Monday. `null` is a future day. */
  weeks: (DayKey | null)[][]
  /** Which column each month label sits above. */
  monthLabels: { column: number; label: string }[]
}

/**
 * A GitHub-shaped grid: one column per week, ending with the week that
 * contains today.
 */
export function buildCalendarGrid(today: Date, weekCount = 53): CalendarGrid {
  const end = startOfDay(today)
  const lastWeekStart = addDays(end, -weekdayIndex(end))
  const firstWeekStart = addDays(lastWeekStart, -(weekCount - 1) * 7)

  const weeks: (DayKey | null)[][] = []
  const monthLabels: { column: number; label: string }[] = []
  let previousMonth = -1

  for (let column = 0; column < weekCount; column += 1) {
    const weekStart = addDays(firstWeekStart, column * 7)
    const days: (DayKey | null)[] = []

    for (let row = 0; row < 7; row += 1) {
      const day = addDays(weekStart, row)
      days.push(day > end ? null : toDayKey(day))
    }
    weeks.push(days)

    // Label a column when its week opens a new month. The first column is
    // skipped because its label would sit over a partial month.
    const month = weekStart.getMonth()
    if (month !== previousMonth) {
      if (column > 0) monthLabels.push({ column, label: MONTH_NAMES[month] })
      previousMonth = month
    }
  }

  return { weeks, monthLabels }
}

export interface HabitStats {
  /** Consecutive days up to today. Today not being done yet doesn't break it. */
  current: number
  longest: number
  /** Days that met the target, all time. */
  total: number
}

export function habitStats(
  counts: Record<DayKey, number>,
  target: number,
  today: Date,
): HabitStats {
  const goal = Math.max(1, target)
  const met = (key: DayKey) => (counts[key] ?? 0) >= goal

  // Current streak. If today isn't logged yet the streak is still alive,
  // so counting starts from yesterday — a streak shouldn't appear broken
  // every morning.
  let current = 0
  let cursor = startOfDay(today)
  if (!met(toDayKey(cursor))) cursor = addDays(cursor, -1)
  while (met(toDayKey(cursor))) {
    current += 1
    cursor = addDays(cursor, -1)
  }

  const completed = Object.keys(counts).filter(met).sort()

  let longest = 0
  let run = 0
  let previous: DayKey | null = null

  for (const key of completed) {
    const isNextDay =
      previous !== null && toDayKey(addDays(fromDayKey(previous), 1)) === key
    run = isNextDay ? run + 1 : 1
    previous = key
    if (run > longest) longest = run
  }

  return { current, longest, total: completed.length }
}

/**
 * Shading level 0–4. With a target of 1 a day is simply done or not; a
 * higher target grades partial progress.
 */
export function intensityLevel(count: number, target: number): number {
  if (count <= 0) return 0

  const ratio = count / Math.max(1, target)
  if (ratio >= 1) return 4
  if (ratio >= 0.66) return 3
  if (ratio >= 0.33) return 2
  return 1
}
