import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from '@tiptap/extension-table'

/**
 * What a table cell may contain.
 *
 * Deliberately narrow. A cell is a few centimetres wide, so blocks that
 * carry their own layout — a habit tracker's year-wide grid, a nested
 * table — cannot render usefully inside one and produce a broken cell
 * rather than a useful block. Restricting the schema stops them arriving
 * by any route, including paste, which the slash menu alone would miss.
 */
const CELL_CONTENT = '(paragraph | bulletList | orderedList | taskList)+'

/**
 * Tables, built on ProseMirror's table implementation.
 *
 * Written on top of the official extension rather than from scratch:
 * column resizing, cell selection, Tab navigation and merges are all
 * genuinely hard to get right, and this is the implementation the rest
 * of the ecosystem has already debugged. What is ours is the content
 * restriction above, the styling, and the toolbar.
 */
export const Tables = [
  Table.configure({
    resizable: true,
    // Below this a column can no longer be dragged narrower. Small enough
    // to allow a tight column, wide enough that the handle stays grabbable.
    cellMinWidth: 56,
    // A table is a block in its own right, not something text flows around.
    allowTableNodeSelection: true,
    HTMLAttributes: { class: 'doc-table' },
  }),
  TableRow,
  TableHeader.extend({ content: CELL_CONTENT }),
  TableCell.extend({ content: CELL_CONTENT }),
]
