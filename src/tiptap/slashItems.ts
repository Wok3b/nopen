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
    id: 'habit',
    label: 'Habit tracker',
    hint: 'A year of days, one square each',
    group: 'Trackers',
    keywords: ['habit', 'streak', 'daily', 'heatmap', 'contribution', 'grid'],
    icon: CalendarCheck,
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
export function filterSlashItems(query: string): SlashItem[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return SLASH_ITEMS

  const scored = SLASH_ITEMS.map((item) => {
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
