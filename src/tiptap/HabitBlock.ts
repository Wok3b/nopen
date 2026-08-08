import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { HabitGrid } from '../components/HabitGrid'

/**
 * A habit tracker block.
 *
 * The definition — name, target, colour — lives in these attributes, so
 * it travels with the document and renaming is an ordinary undoable edit.
 * Only the logged days go to SQLite, keyed by `habitId`.
 */
export const HabitBlock = Node.create({
  name: 'habit',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      habitId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-habit-id'),
        renderHTML: (attributes) => ({
          'data-habit-id': attributes.habitId as string,
        }),
      },
      name: {
        default: 'New habit',
        parseHTML: (element) => element.getAttribute('data-name') ?? 'New habit',
        renderHTML: (attributes) => ({ 'data-name': attributes.name as string }),
      },
      target: {
        default: 1,
        parseHTML: (element) => Number(element.getAttribute('data-target') ?? 1),
        renderHTML: (attributes) => ({
          'data-target': String(attributes.target as number),
        }),
      },
      color: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-color'),
        renderHTML: (attributes) =>
          attributes.color ? { 'data-color': attributes.color as string } : {},
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-habit-id]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-habit': '' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(HabitGrid)
  },
})
