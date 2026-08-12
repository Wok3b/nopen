import type { Editor, Range } from '@tiptap/core'
import { nanoid } from 'nanoid'
import {
  CalendarCheck,
  CheckSquare,
  ChevronRight,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table as TableIcon,
  Type,
  type LucideIcon,
} from 'lucide-react'

export interface SlashItem {
  id: string
  label: string
  /** Shown after the label; says what you get, not how it's built. */
  hint: string
  group: string
  /** Extra words that should match this item while typing. */
  keywords: string[]
  icon: LucideIcon
  /**
   * Offered inside a table cell. False for blocks that are far wider than
   * a cell or make no sense nested in one, which would otherwise produce
   * a broken layout rather than a useful block.
   */
  inTable?: boolean
  run: (editor: Editor, range: Range) => void
}

export const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'paragraph',
    label: 'Text',
    hint: 'Plain paragraph',
    group: 'Basic',
    keywords: ['paragraph', 'body', 'plain'],
    icon: Type,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setNode('paragraph').run(),
  },
  {
    id: 'heading1',
    label: 'Heading 1',
    hint: 'Section title',
    group: 'Basic',
    keywords: ['h1', 'title', 'large'],
    icon: Heading1,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .setNode('heading', { level: 1 })
        .run(),
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    hint: 'Subsection title',
    group: 'Basic',
    keywords: ['h2', 'subtitle', 'medium'],
    icon: Heading2,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .setNode('heading', { level: 2 })
        .run(),
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    hint: 'Smallest title',
    group: 'Basic',
    keywords: ['h3', 'small'],
    icon: Heading3,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .setNode('heading', { level: 3 })
        .run(),
  },
  {
    id: 'bulletList',
    label: 'Bulleted list',
    hint: 'Unordered points',
    group: 'Lists',
    keywords: ['ul', 'bullet', 'unordered', 'point'],
    icon: List,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    id: 'orderedList',
    label: 'Numbered list',
    hint: 'Ordered steps',
    group: 'Lists',
    keywords: ['ol', 'number', 'ordered', 'step'],
    icon: ListOrdered,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    id: 'taskList',
    label: 'To-do list',
    hint: 'Checkboxes you can tick',
    group: 'Lists',
    keywords: ['todo', 'task', 'check', 'checkbox'],
    icon: CheckSquare,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    id: 'toggle',
    label: 'Quote',
    hint: 'Set text apart',
    group: 'Blocks',
    keywords: ['blockquote', 'cite', 'callout'],
    icon: Quote,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    id: 'codeBlock',
    label: 'Code',
    hint: 'Monospaced block',
    group: 'Blocks',
    keywords: ['code', 'snippet', 'pre', 'syntax'],
    icon: Code2,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
  },
  {
    id: 'divider',
    label: 'Divider',
    hint: 'Horizontal rule',
    group: 'Blocks',
    keywords: ['hr', 'rule', 'separator', 'line'],
    icon: Minus,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    id: 'table',
    label: 'Table',
    hint: 'Rows and columns you can resize',
    group: 'Blocks',
    keywords: ['table', 'grid', 'rows', 'columns', 'spreadsheet'],
    icon: TableIcon,
    // Tables inside tables are a maintenance and layout trap.
    inTable: false,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        // Three columns is the most common starting shape, and a header
        // row is nearly always wanted; deleting one is easier than
        // discovering how to add it.
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    id: 'habit',
    label: 'Habit tracker',
    hint: 'A year of days, one square each',
    group: 'Trackers',
    keywords: ['habit', 'streak', 'daily', 'heatmap', 'contribution', 'grid'],
    icon: CalendarCheck,
    // A year-wide grid cannot fit a table cell in any useful way.
    inTable: false,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'habit',
          // Minted here rather than in the node view: the id keys the
          // logged days, so it has to exist before the block renders.
          attrs: { habitId: nanoid(10), name: '', target: 1, color: null },
        })
        .run(),
  },
]

/** Icon used for the group headings in the menu. */
export const GROUP_ICON = ChevronRight

/**
 * Ranks items against what the user has typed after the slash. An exact
 * prefix on the label beats a keyword hit, so "co" lands on Code rather
 * than on whichever item happens to list "code" first.
 */
export function filterSlashItems(
  query: string,
  insideTable = false,
): SlashItem[] {
  const available = insideTable
    ? SLASH_ITEMS.filter((item) => item.inTable !== false)
    : SLASH_ITEMS

  const needle = query.trim().toLowerCase()
  if (!needle) return available

  const scored = available.map((item) => {
    const label = item.label.toLowerCase()
    let score = -1

    if (label.startsWith(needle)) score = 0
    else if (label.includes(needle)) score = 1
    else if (item.keywords.some((word) => word.startsWith(needle))) score = 2
    else if (item.keywords.some((word) => word.includes(needle))) score = 3

    return { item, score }
  }).filter((entry) => entry.score >= 0)

  scored.sort((a, b) => a.score - b.score)
  return scored.map((entry) => entry.item)
}
