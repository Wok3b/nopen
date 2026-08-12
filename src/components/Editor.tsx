import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorContent, useEditor } from '@tiptap/react'
import { Plus } from 'lucide-react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extension-placeholder'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'

import * as db from '../lib/db'
import { docToLinks, docToPlainText } from '../lib/text'
import type { Doc, PageId } from '../lib/types'
import { useApp } from '../store'
import { BlockId } from '../tiptap/BlockId'
import { HabitBlock } from '../tiptap/HabitBlock'
import { SlashCommand, type SlashState } from '../tiptap/SlashCommand'
import { Tables } from '../tiptap/table'
import { lowlight } from '../tiptap/highlight'
import type { SlashItem } from '../tiptap/slashItems'
import { BlockSheet } from './BlockSheet'
import { SlashMenu } from './SlashMenu'
import { TableToolbar } from './TableToolbar'

const SAVE_DELAY = 700

type SaveState = 'idle' | 'pending' | 'saved'

interface Props {
  pageId: PageId
}

/**
 * The document surface: title, body, and the block menu.
 *
 * Mounted with `key={pageId}` by the shell, so every page gets a fresh
 * editor and there is no stale content to reconcile.
 */
export function Editor({ pageId }: Props) {
  const renamePage = useApp((state) => state.rename)
  const mode = useApp((state) => state.mode)
  const editable = mode === 'edit'

  const [title, setTitle] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [sheetOpen, setSheetOpen] = useState(false)

  // Edits are buffered here rather than read back from the editor at save
  // time. On unmount TipTap destroys the editor before our cleanup runs,
  // so the final save has to come from somewhere it can't reach.
  const pendingDoc = useRef<Doc | null>(null)
  const pendingTitle = useRef<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pageScroller = useRef<HTMLDivElement>(null)
  // The extensions are built before the editor exists, and one of them
  // needs to reach back into it.
  const editorRef = useRef<TiptapEditor | null>(null)

  // Slash menu. Mirrored into refs because ProseMirror's key handler runs
  // outside React and needs these values synchronously.
  const [slash, setSlash] = useState<SlashState | null>(null)
  const [selected, setSelected] = useState(0)
  const slashRef = useRef<SlashState | null>(null)
  const selectedRef = useRef(0)
  const dismissedRef = useRef(false)

  const showSlash = useCallback((state: SlashState | null) => {
    slashRef.current = state
    setSlash(state)
  }, [])

  const moveSelection = useCallback((index: number) => {
    selectedRef.current = index
    setSelected(index)
  }, [])

  /**
   * Ticks a to-do while the editor is read-only.
   *
   * TipTap calls this instead of editing the document itself, so the
   * transaction is ours to apply. The item is found by its block id
   * rather than by node identity, which goes stale as the document is
   * rebuilt around it.
   */
  const toggleReadOnlyTask = useCallback(
    (node: ProseMirrorNode, checked: boolean) => {
      const editor = editorRef.current
      if (!editor) return false

      const blockId = node.attrs.blockId as string | undefined
      let target = -1

      editor.state.doc.descendants((candidate, pos) => {
        if (target !== -1) return false
        if (candidate.type.name !== 'taskItem') return true

        const matches = blockId
          ? candidate.attrs.blockId === blockId
          : candidate === node
        if (matches) target = pos
        return true
      })

      if (target === -1) return false

      const current = editor.state.doc.nodeAt(target)
      if (!current) return false

      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(target, undefined, {
          ...current.attrs,
          checked,
        }),
      )
      return true
    },
    [],
  )

  /** Writes whatever is buffered. Safe to call at any time, including twice. */
  const flushSave = useCallback(async () => {
    const doc = pendingDoc.current
    const nextTitle = pendingTitle.current
    pendingDoc.current = null
    pendingTitle.current = null

    if (doc) {
      await db.savePageDoc(pageId, doc, docToPlainText(doc))
      await db.syncPageLinks(pageId, docToLinks(doc))
    }
    if (nextTitle !== null) {
      await renamePage(pageId, nextTitle)
    }
    if (doc || nextTitle !== null) setSaveState('saved')
  }, [pageId, renamePage])

  const scheduleSave = useCallback(() => {
    setSaveState('pending')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => void flushSave(), SAVE_DELAY)
  }, [flushSave])

  // Built once. Rebuilding the extension array tears down the editor.
  const extensions = useMemo(
    () => [
      StarterKit.configure({
        codeBlock: false,
        link: { openOnClick: false, autolink: true },
      }),
      CodeBlockLowlight.configure({
        lowlight,
        // Identifiers are not misspelled prose. The attribute is
        // inherited, so this covers the whole block.
        HTMLAttributes: { spellcheck: 'false' },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
        // Ticking a to-do is using the page, not editing it, so it stays
        // available in view mode.
        onReadOnlyChecked: toggleReadOnlyTask,
      }),
      Placeholder.configure({
        placeholder: ({ editor, node }) =>
          editor.isEditable && node.type.name === 'paragraph'
            ? "Write, or press '/' for blocks"
            : '',
        showOnlyCurrent: true,
      }),
      ...Tables,
      HabitBlock,
      BlockId,
      SlashCommand.configure({
        onOpen: (state) => {
          dismissedRef.current = false
          moveSelection(0)
          showSlash(state)
        },
        onUpdate: (state) => {
          if (dismissedRef.current) return
          // Ranking shifts as you type, so the old index would point at
          // whatever moved into that row.
          moveSelection(0)
          showSlash(state)
        },
        onClose: () => {
          dismissedRef.current = false
          showSlash(null)
        },
        onKeyDown: (event) => {
          const state = slashRef.current
          if (!state) return false

          const count = state.items.length

          if (event.key === 'ArrowDown') {
            moveSelection(count ? (selectedRef.current + 1) % count : 0)
            return true
          }
          if (event.key === 'ArrowUp') {
            moveSelection(count ? (selectedRef.current - 1 + count) % count : 0)
            return true
          }
          if (event.key === 'Enter') {
            const item = state.items[selectedRef.current]
            if (!item) return false
            state.select(item)
            return true
          }
          if (event.key === 'Escape') {
            // Stays dismissed until the suggestion exits; otherwise the
            // next keystroke pops it straight back open.
            dismissedRef.current = true
            showSlash(null)
            return true
          }
          return false
        },
      }),
    ],
    [moveSelection, showSlash, toggleReadOnlyTask],
  )

  // `editable` is passed here too, not only set by the effect below, so
  // opening the app in view mode never flashes an editable document.
  const editor = useEditor({ extensions, editable })

  useEffect(() => {
    editorRef.current = editor
  }, [editor])

  useEffect(() => {
    if (!editor || editor.isEditable === editable) return
    editor.setEditable(editable)
    // An empty transaction so decorations recompute — otherwise the
    // "press / for blocks" placeholder lingers into view mode.
    editor.view.dispatch(editor.state.tr)
  }, [editor, editable])

  // Bound here rather than passed to useEditor, so the handler always
  // closes over the current save functions instead of the first render's.
  useEffect(() => {
    if (!editor) return

    const onUpdate = () => {
      pendingDoc.current = editor.getJSON() as Doc
      scheduleSave()
    }

    editor.on('update', onUpdate)
    return () => {
      editor.off('update', onUpdate)
    }
  }, [editor, scheduleSave])

  // Load the page once both it and the editor are ready.
  useEffect(() => {
    if (!editor) return
    let cancelled = false

    void db.getPage(pageId).then((page) => {
      if (cancelled || !page) return
      setTitle(page.title)
      // Loading is not an edit — emitting an update here would schedule
      // a pointless save on every navigation.
      editor.commands.setContent(page.doc as never, { emitUpdate: false })
      setLoaded(true)

      // Two frames, not one: node views mount after the document commit,
      // so a single frame can land before the last block has sized itself
      // and the reset gets undone.
      requestAnimationFrame(() => {
        if (pageScroller.current) pageScroller.current.scrollTop = 0
        requestAnimationFrame(() => {
          if (pageScroller.current) pageScroller.current.scrollTop = 0
        })
      })
    })

    return () => {
      cancelled = true
    }
  }, [editor, pageId])

  // Final save on navigate-away. Kept in a ref so the cleanup below can
  // stay an unmount-only effect.
  const flushRef = useRef(flushSave)
  useEffect(() => {
    flushRef.current = flushSave
  }, [flushSave])

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      void flushRef.current()
    },
    [],
  )

  const onTitleChange = (value: string) => {
    setTitle(value)
    pendingTitle.current = value
    scheduleSave()
  }

  const onSelectSlashItem = (item: SlashItem) => {
    slashRef.current?.select(item)
  }

  /**
   * Inserts a block from the touch sheet.
   *
   * The slash menu hands each item the range of the "/query" text to
   * replace. There is no such text here, so the block goes onto a fresh
   * empty paragraph at the end and the item is given an empty range
   * there — otherwise it would convert whatever you last typed.
   */
  const insertBlockFromSheet = (item: SlashItem) => {
    setSheetOpen(false)
    if (!editor) return

    const last = editor.state.doc.lastChild
    const needsParagraph =
      !last || last.type.name !== 'paragraph' || last.content.size > 0

    const chain = editor.chain().focus('end')
    if (needsParagraph) {
      chain.insertContentAt(editor.state.doc.content.size, { type: 'paragraph' })
    }
    chain.run()

    const at = editor.state.selection.from
    item.run(editor, { from: at, to: at })
  }

  return (
    <div ref={pageScroller} className="page-scroll relative flex h-full flex-col">
      <div className="mx-auto w-full max-w-[42rem] flex-1 px-5 pt-6 pb-40 md:px-12 md:pt-14 md:pb-32">
        <TitleField
          value={title}
          readOnly={!editable}
          onChange={onTitleChange}
          onCommit={() => editor?.commands.focus('start')}
        />

        <div className="doc mt-3">
          <EditorContent editor={editor} />
        </div>
      </div>

      {loaded && saveState === 'pending' && <SaveBadge />}

      <TableToolbar editor={editor} editable={editable} />

      {slash && (
        <SlashMenu
          state={slash}
          selected={selected}
          onHover={moveSelection}
          onSelect={onSelectSlashItem}
        />
      )}

      {/* Touch-only, and only when there is something to insert into. */}
      {editable && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label="Insert block"
          style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-5 z-30 grid size-13 place-items-center rounded-full bg-accent text-accent-ink shadow-lg active:opacity-90 md:hidden"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}

      <BlockSheet
        open={sheetOpen}
        insideTable={editor?.isActive('table') ?? false}
        onClose={() => setSheetOpen(false)}
        onPick={insertBlockFromSheet}
      />
    </div>
  )
}

interface TitleFieldProps {
  value: string
  readOnly: boolean
  onChange: (value: string) => void
  onCommit: () => void
}

/** Auto-growing title. A textarea so long titles wrap rather than scroll. */
function TitleField({ value, readOnly, onChange, onCommit }: TitleFieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      readOnly={readOnly}
      // Shown in both modes: the sidebar calls a nameless page "Untitled"
      // too, and a blank space would just look broken.
      placeholder="Untitled"
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        // Enter belongs to the body, not the title.
        if (event.key === 'Enter') {
          event.preventDefault()
          onCommit()
        }
      }}
      className="w-full resize-none overflow-hidden border-none bg-transparent font-doc text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-ink outline-none select-text placeholder:text-ink-3 md:text-[2.125rem]"
    />
  )
}

/**
 * Shown only while a write is outstanding. A permanent "Saved" badge is
 * noise — saved is the normal state, and saying so constantly means
 * nothing.
 */
function SaveBadge() {
  return (
    <div className="pointer-events-none fixed right-5 bottom-4 rounded-full border border-rule bg-raised px-2.5 py-1 text-micro text-ink-3">
      Saving…
    </div>
  )
}
