/**
 * Fractional indexing.
 *
 * Sibling order is a float rather than a contiguous 0..n rank, so moving
 * one item writes exactly one row instead of renumbering the whole list.
 */

const STEP = 1024

/**
 * A position that sorts between `before` and `after`. Pass `null` for
 * either end of the list.
 */
export function positionBetween(
  before: number | null,
  after: number | null,
): number {
  if (before === null && after === null) return STEP
  if (before === null) return after! - STEP
  if (after === null) return before + STEP
  return (before + after) / 2
}

/**
 * Doubles halve the gap each time, so after ~50 inserts in the same spot
 * the midpoint stops being representable. Callers should check this and
 * renumber that one sibling list when it trips.
 */
export function needsRebalance(before: number, after: number): boolean {
  return Math.abs(after - before) < 1e-6
}

/** Evenly spaced positions for a list that has been rebalanced. */
export function rebalanced(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * STEP)
}
