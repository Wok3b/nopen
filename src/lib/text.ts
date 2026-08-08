import type { Doc, PageId } from './types'

/** The shape of a ProseMirror node once it has been serialised to JSON. */
interface JsonNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
  content?: JsonNode[]
}

function visit(node: JsonNode, fn: (node: JsonNode) => void): void {
  fn(node)
  for (const child of node.content ?? []) visit(child, fn)
}

/**
 * Flattens a document to searchable text. Stored alongside the document
 * on every save; the FTS index reads this and never the JSON.
 */
export function docToPlainText(doc: Doc): string {
  const parts: string[] = []

  visit(doc as JsonNode, (node) => {
    if (node.text) parts.push(node.text)
    // Block boundaries become spaces so words either side don't fuse.
    else if (node.type && node.type !== 'text') parts.push(' ')
  })

  return parts.join('').replace(/\s+/g, ' ').trim()
}

/** Internal links found in a document, for the backlinks table. */
export function docToLinks(
  doc: Doc,
): { targetId: PageId; blockId: string }[] {
  const links: { targetId: PageId; blockId: string }[] = []
  let currentBlock = ''

  visit(doc as JsonNode, (node) => {
    const blockId = node.attrs?.blockId
    if (typeof blockId === 'string') currentBlock = blockId

    for (const mark of node.marks ?? []) {
      if (mark.type !== 'link') continue
      const href = mark.attrs?.href
      // Internal links use the nopen://<page-id> scheme; anything else
      // is a real URL and opens in the browser.
      if (typeof href === 'string' && href.startsWith('nopen://')) {
        links.push({ targetId: href.slice('nopen://'.length), blockId: currentBlock })
      }
    }
  })

  return links
}

/** First line of body text, used as a preview when a page has no title. */
export function docExcerpt(doc: Doc, limit = 120): string {
  const text = docToPlainText(doc)
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text
}
