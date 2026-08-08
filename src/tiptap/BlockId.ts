import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { nanoid } from 'nanoid'

/** Block types that get a stable identity. Inline nodes don't need one. */
const BLOCK_TYPES = [
  'paragraph',
  'heading',
  'blockquote',
  'codeBlock',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'horizontalRule',
]

/**
 * Gives every block a stable id that survives editing and round-trips
 * through the stored JSON.
 *
 * This is what keeps the "one document per page" storage decision from
 * costing anything: blocks stay individually addressable for links,
 * backlinks and future sync, without a database row each.
 */
export const BlockId = Extension.create({
  name: 'blockId',

  addGlobalAttributes() {
    return [
      {
        types: BLOCK_TYPES,
        attributes: {
          blockId: {
            default: null,
            parseHTML: (element) => element.getAttribute('data-block-id'),
            renderHTML: (attributes) =>
              attributes.blockId
                ? { 'data-block-id': attributes.blockId as string }
                : {},
            // Splitting a block should mint a new id for the second half
            // rather than duplicate the original.
            keepOnSplit: false,
          },
        },
      },
    ]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockId'),

        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((transaction) => transaction.docChanged)) {
            return null
          }

          const tr = newState.tr
          const seen = new Set<string>()
          let changed = false

          newState.doc.descendants((node, pos) => {
            if (!BLOCK_TYPES.includes(node.type.name)) return

            const id = node.attrs.blockId as string | null

            // Missing, or duplicated by a copy-paste — either way it
            // needs a fresh one. Setting an attribute doesn't change the
            // document's size, so `pos` stays valid as we walk.
            if (!id || seen.has(id)) {
              const fresh = nanoid(10)
              tr.setNodeAttribute(pos, 'blockId', fresh)
              seen.add(fresh)
              changed = true
            } else {
              seen.add(id)
            }
          })

          return changed ? tr : null
        },
      }),
    ]
  },
})
