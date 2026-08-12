import { Extension } from '@tiptap/core'
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion'
import { filterSlashItems, type SlashItem } from './slashItems'

/** Everything the React menu needs in order to draw and act. */
export interface SlashState {
  items: SlashItem[]
  query: string
  /** Caret rectangle in viewport coordinates, for positioning. */
  rect: DOMRect | null
  /** Runs an item and removes the "/query" text that triggered it. */
  select: (item: SlashItem) => void
}

export interface SlashCommandOptions {
  onOpen: (state: SlashState) => void
  onUpdate: (state: SlashState) => void
  onClose: () => void
  /**
   * Returns true when the menu consumed the key. ProseMirror uses that
   * to decide whether the editor should also see it.
   */
  onKeyDown: (event: KeyboardEvent) => boolean
}

function toState(props: SuggestionProps<SlashItem>): SlashState {
  return {
    items: props.items,
    query: props.query,
    rect: props.clientRect?.() ?? null,
    select: (item) => props.command(item),
  }
}

/**
 * Types "/" to open the block menu.
 *
 * The extension owns detection and insertion; rendering lives in React
 * so the menu can share the app's styling. The two meet through these
 * four callbacks.
 */
export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: 'slashCommand',

  addOptions() {
    return {
      onOpen: () => {},
      onUpdate: () => {},
      onClose: () => {},
      onKeyDown: () => false,
    }
  },

  addProseMirrorPlugins() {
    const options = this.options

    return [
      Suggestion<SlashItem>({
        editor: this.editor,
        char: '/',
        // A slash mid-sentence is usually punctuation ("and/or"), so the
        // menu only opens where a block could actually start.
        startOfLine: true,
        allowSpaces: false,

        // Inside a table cell the menu hides blocks that cannot fit one.
        items: ({ query, editor }) =>
          filterSlashItems(query, editor.isActive('table')),

        command: ({ editor, range, props }) => props.run(editor, range),

        render: () => ({
          onStart: (props) => options.onOpen(toState(props)),
          onUpdate: (props) => options.onUpdate(toState(props)),
          onKeyDown: ({ event }) => options.onKeyDown(event),
          onExit: () => options.onClose(),
        }),
      }),
    ]
  },
})
