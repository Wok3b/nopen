import { SLASH_ITEMS, type SlashItem } from '../tiptap/slashItems'

interface Props {
  open: boolean
  /** Hides blocks that cannot fit a table cell, as the slash menu does. */
  insideTable: boolean
  onClose: () => void
  onPick: (item: SlashItem) => void
}

/**
 * The block menu, as a bottom sheet.
 *
 * On a desktop the same list is reached by typing `/`. A phone keyboard
 * makes that a three-tap detour, so touch gets a button and a sheet
 * instead — same items, same order, reached differently.
 */
export function BlockSheet({ open, insideTable, onClose, onPick }: Props) {
  if (!open) return null

  const items = insideTable
    ? SLASH_ITEMS.filter((item) => item.inTable !== false)
    : SLASH_ITEMS

  let lastGroup = ''

  return (
    <>
      <button
        type="button"
        aria-label="Close block menu"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/40"
      />

      <div
        role="dialog"
        aria-label="Insert block"
        className="pb-safe fixed inset-x-0 bottom-0 z-50 max-h-[72vh] overflow-y-auto rounded-t-2xl border-t border-rule bg-raised"
      >
        {/* The grab handle is decoration, but it is the thing that tells
            people a sheet can be dismissed downward. */}
        <div className="sticky top-0 flex justify-center bg-raised pt-2.5 pb-1.5">
          <span className="h-1 w-9 rounded-full bg-rule-strong" aria-hidden />
        </div>

        <div className="px-2 pb-4">
          {items.map((item) => {
            const showHeading = item.group !== lastGroup
            if (showHeading) lastGroup = item.group
            const Icon = item.icon

            return (
              <div key={item.id}>
                {showHeading && (
                  <div className="px-3 pt-3 pb-1 text-micro font-medium tracking-wider text-ink-3 uppercase">
                    {item.group}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onPick(item)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left active:bg-accent-soft"
                >
                  <span className="grid size-9 flex-none place-items-center rounded-md border border-rule text-ink-2">
                    <Icon size={16} strokeWidth={2} aria-hidden />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui-lg font-medium text-ink">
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
      </div>
    </>
  )
}
