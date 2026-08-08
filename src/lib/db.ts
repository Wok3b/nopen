/**
 * SQLite access layer.
 *
 * Everything the app persists goes through here, as plain SQL. Where it
 * lands — a file on disk under Tauri, IndexedDB in a browser — is the
 * driver's problem (see driver.ts); the statements below are identical
 * either way.
 */

import { getDriver } from './driver'
import { nanoid } from 'nanoid'
import {
  DEFAULT_VIEW_CONFIG,
  EMPTY_DOC,
  type Doc,
  type DbProperty,
  type DbRow,
  type DbView,
  type Page,
  type PageContent,
  type PageId,
  type PageNode,
  type PropertyConfig,
  type PropertyType,
  type PropertyValue,
  type SearchHit,
  type ViewConfig,
  type ViewType,
} from './types'
import { positionBetween } from './position'

/** Lazily opens the connection; every later call reuses it. */
const db = getDriver

/** Forces any buffered writes out. The web driver batches; Tauri doesn't. */
export async function flush(): Promise<void> {
  await (await db()).flush()
}

// ── Row shapes as SQLite returns them ─────────────────────────────────

interface PageRow {
  id: string
  parent_id: string | null
  title: string
  icon: string | null
  cover: string | null
  position: number
  is_database: number
  archived: number
  created_at: number
  updated_at: number
}

interface PageContentRow extends PageRow {
  doc: string
}

const PAGE_FIELDS = [
  'id',
  'parent_id',
  'title',
  'icon',
  'cover',
  'position',
  'is_database',
  'archived',
  'created_at',
  'updated_at',
] as const

/** `pageColumns()` → "id, parent_id, …"; `pageColumns('p')` → "p.id, …". */
function pageColumns(alias?: string): string {
  const prefix = alias ? `${alias}.` : ''
  return PAGE_FIELDS.map((field) => prefix + field).join(', ')
}

const PAGE_COLUMNS = pageColumns()

function toPage(row: PageRow): Page {
  return {
    id: row.id,
    parentId: row.parent_id,
    title: row.title,
    icon: row.icon,
    cover: row.cover,
    position: row.position,
    isDatabase: row.is_database === 1,
    archived: row.archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** Tolerates malformed JSON rather than taking the whole app down. */
function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

// ── Pages ─────────────────────────────────────────────────────────────

/** Every non-archived page, flat. The sidebar builds its tree from this. */
export async function listPages(): Promise<Page[]> {
  const rows = await (await db()).select<PageRow[]>(
    `SELECT ${PAGE_COLUMNS} FROM pages
     WHERE archived = 0
     ORDER BY position`,
  )
  return rows.map(toPage)
}

/** The sidebar tree, roots first, each level ordered by position. */
export async function listPageTree(): Promise<PageNode[]> {
  const pages = await listPages()
  const nodes = new Map<PageId, PageNode>(
    pages.map((p) => [p.id, { ...p, children: [] }]),
  )

  const roots: PageNode[] = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export async function getPage(id: PageId): Promise<PageContent | null> {
  const rows = await (await db()).select<PageContentRow[]>(
    `SELECT ${PAGE_COLUMNS}, doc FROM pages WHERE id = $1`,
    [id],
  )
  if (rows.length === 0) return null
  return { ...toPage(rows[0]), doc: parseJson<Doc>(rows[0].doc, EMPTY_DOC) }
}

export async function createPage(options: {
  parentId?: PageId | null
  title?: string
  icon?: string | null
  isDatabase?: boolean
} = {}): Promise<PageId> {
  const { parentId = null, title = '', icon = null, isDatabase = false } = options
  const id = nanoid()
  const position = await nextPosition(parentId)

  await (await db()).execute(
    `INSERT INTO pages (id, parent_id, title, icon, position, is_database, doc)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, parentId, title, icon, position, isDatabase ? 1 : 0, JSON.stringify(EMPTY_DOC)],
  )
  return id
}

/** A position that puts a new page at the end of its sibling list. */
async function nextPosition(parentId: PageId | null): Promise<number> {
  const rows = await (await db()).select<{ max_position: number | null }[]>(
    parentId === null
      ? `SELECT MAX(position) AS max_position FROM pages WHERE parent_id IS NULL`
      : `SELECT MAX(position) AS max_position FROM pages WHERE parent_id = $1`,
    parentId === null ? [] : [parentId],
  )
  return positionBetween(rows[0]?.max_position ?? null, null)
}

/**
 * Saves the body. `plainText` feeds the search index and is derived from
 * the document by the caller, which is the only place that knows how to
 * walk TipTap's node tree.
 */
export async function savePageDoc(
  id: PageId,
  doc: Doc,
  plainText: string,
): Promise<void> {
  await (await db()).execute(
    `UPDATE pages
     SET doc = $1, plain_text = $2, updated_at = unixepoch()
     WHERE id = $3`,
    [JSON.stringify(doc), plainText, id],
  )
}

export async function renamePage(id: PageId, title: string): Promise<void> {
  await (await db()).execute(
    `UPDATE pages SET title = $1, updated_at = unixepoch() WHERE id = $2`,
    [title, id],
  )
}

export async function setPageIcon(
  id: PageId,
  icon: string | null,
): Promise<void> {
  await (await db()).execute(
    `UPDATE pages SET icon = $1, updated_at = unixepoch() WHERE id = $2`,
    [icon, id],
  )
}

/**
 * Reparents and reorders in one write. `before`/`after` are the positions
 * of the pages the caller dropped between.
 */
export async function movePage(
  id: PageId,
  parentId: PageId | null,
  before: number | null,
  after: number | null,
): Promise<void> {
  await (await db()).execute(
    `UPDATE pages
     SET parent_id = $1, position = $2, updated_at = unixepoch()
     WHERE id = $3`,
    [parentId, positionBetween(before, after), id],
  )
}

/** Soft delete. Children cascade, so a subtree archives as a unit. */
export async function archivePage(id: PageId): Promise<void> {
  await (await db()).execute(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM pages WHERE id = $1
       UNION ALL
       SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
     )
     UPDATE pages SET archived = 1, updated_at = unixepoch()
     WHERE id IN (SELECT id FROM subtree)`,
    [id],
  )
}

export async function restorePage(id: PageId): Promise<void> {
  await (await db()).execute(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM pages WHERE id = $1
       UNION ALL
       SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
     )
     UPDATE pages SET archived = 0, updated_at = unixepoch()
     WHERE id IN (SELECT id FROM subtree)`,
    [id],
  )
}

export async function listArchivedPages(): Promise<Page[]> {
  const rows = await (await db()).select<PageRow[]>(
    `SELECT ${PAGE_COLUMNS} FROM pages
     WHERE archived = 1
     ORDER BY updated_at DESC`,
  )
  return rows.map(toPage)
}

/** Irreversible. The ON DELETE CASCADE takes the whole subtree with it. */
export async function deletePagePermanently(id: PageId): Promise<void> {
  await (await db()).execute(`DELETE FROM pages WHERE id = $1`, [id])
}

// ── Search ────────────────────────────────────────────────────────────

/**
 * FTS5 over titles and body text. Each term becomes a prefix match so
 * results appear while the user is still typing the word.
 */
export async function searchPages(
  query: string,
  limit = 25,
): Promise<SearchHit[]> {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    // Quote every term, then append *, so punctuation can't be read as
    // FTS5 operator syntax.
    .map((term) => `"${term.replace(/"/g, '""')}"*`)

  if (terms.length === 0) return []

  return (await db()).select<SearchHit[]>(
    `SELECT p.id, p.title, p.icon,
            snippet(pages_fts, 1, '‹', '›', '…', 12) AS snippet
     FROM pages_fts
     JOIN pages p ON p.rowid = pages_fts.rowid
     WHERE pages_fts MATCH $1 AND p.archived = 0
     ORDER BY bm25(pages_fts, 10.0, 1.0)
     LIMIT $2`,
    [terms.join(' '), limit],
  )
}

// ── Backlinks ─────────────────────────────────────────────────────────

/** Replaces every link recorded for a page. Called on save. */
export async function syncPageLinks(
  sourceId: PageId,
  targets: { targetId: PageId; blockId: string }[],
): Promise<void> {
  const conn = await db()
  await conn.execute(`DELETE FROM page_links WHERE source_page_id = $1`, [
    sourceId,
  ])
  for (const { targetId, blockId } of targets) {
    await conn.execute(
      `INSERT OR IGNORE INTO page_links (source_page_id, target_page_id, block_id)
       VALUES ($1, $2, $3)`,
      [sourceId, targetId, blockId],
    )
  }
}

/** Pages that link to this one. */
export async function getBacklinks(id: PageId): Promise<Page[]> {
  const rows = await (await db()).select<PageRow[]>(
    `SELECT DISTINCT ${pageColumns('p')}
     FROM page_links l
     JOIN pages p ON p.id = l.source_page_id
     WHERE l.target_page_id = $1 AND p.archived = 0`,
    [id],
  )
  return rows.map(toPage)
}

// ── Database properties ───────────────────────────────────────────────

interface PropertyRow {
  id: string
  page_id: string
  name: string
  type: string
  config: string
  position: number
}

export async function listProperties(
  databaseId: PageId,
): Promise<DbProperty[]> {
  const rows = await (await db()).select<PropertyRow[]>(
    `SELECT id, page_id, name, type, config, position
     FROM db_properties WHERE page_id = $1 ORDER BY position`,
    [databaseId],
  )
  return rows.map((row) => ({
    id: row.id,
    pageId: row.page_id,
    name: row.name,
    type: row.type as PropertyType,
    config: parseJson<PropertyConfig>(row.config, {}),
    position: row.position,
  }))
}

export async function createProperty(
  databaseId: PageId,
  name: string,
  type: PropertyType,
  config: PropertyConfig = {},
): Promise<string> {
  const id = nanoid()
  const rows = await (await db()).select<{ max_position: number | null }[]>(
    `SELECT MAX(position) AS max_position FROM db_properties WHERE page_id = $1`,
    [databaseId],
  )

  await (await db()).execute(
    `INSERT INTO db_properties (id, page_id, name, type, config, position)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      databaseId,
      name,
      type,
      JSON.stringify(config),
      positionBetween(rows[0]?.max_position ?? null, null),
    ],
  )
  return id
}

export async function updateProperty(
  id: string,
  changes: { name?: string; type?: PropertyType; config?: PropertyConfig },
): Promise<void> {
  const conn = await db()
  if (changes.name !== undefined) {
    await conn.execute(`UPDATE db_properties SET name = $1 WHERE id = $2`, [
      changes.name,
      id,
    ])
  }
  if (changes.type !== undefined) {
    await conn.execute(`UPDATE db_properties SET type = $1 WHERE id = $2`, [
      changes.type,
      id,
    ])
  }
  if (changes.config !== undefined) {
    await conn.execute(`UPDATE db_properties SET config = $1 WHERE id = $2`, [
      JSON.stringify(changes.config),
      id,
    ])
  }
}

/** Drops the column and, by cascade, every value stored under it. */
export async function deleteProperty(id: string): Promise<void> {
  await (await db()).execute(`DELETE FROM db_properties WHERE id = $1`, [id])
}

// ── Database rows ─────────────────────────────────────────────────────

/**
 * Every row of a database with its cell values. Filtering and sorting
 * happen in the view layer: the value column is JSON, so SQL can't order
 * it meaningfully without knowing each property's type.
 */
export async function listRows(databaseId: PageId): Promise<DbRow[]> {
  const conn = await db()

  const pageRows = await conn.select<(PageRow & { row_position: number })[]>(
    `SELECT ${pageColumns('p')},
            r.position AS row_position
     FROM db_rows r
     JOIN pages p ON p.id = r.page_id
     WHERE r.database_id = $1 AND p.archived = 0
     ORDER BY r.position`,
    [databaseId],
  )

  const valueRows = await conn.select<
    { page_id: string; property_id: string; value: string }[]
  >(
    `SELECT v.page_id, v.property_id, v.value
     FROM db_values v
     JOIN db_rows r ON r.page_id = v.page_id
     WHERE r.database_id = $1`,
    [databaseId],
  )

  const byPage = new Map<string, Record<string, PropertyValue>>()
  for (const v of valueRows) {
    const bucket = byPage.get(v.page_id) ?? {}
    bucket[v.property_id] = parseJson<PropertyValue>(v.value, null)
    byPage.set(v.page_id, bucket)
  }

  return pageRows.map((row) => ({
    page: toPage(row),
    values: byPage.get(row.id) ?? {},
  }))
}

/** Creates the backing page and registers it as a row, in that order. */
export async function createRow(databaseId: PageId): Promise<PageId> {
  const pageId = await createPage({ parentId: databaseId })
  const rows = await (await db()).select<{ max_position: number | null }[]>(
    `SELECT MAX(position) AS max_position FROM db_rows WHERE database_id = $1`,
    [databaseId],
  )

  await (await db()).execute(
    `INSERT INTO db_rows (page_id, database_id, position) VALUES ($1, $2, $3)`,
    [pageId, databaseId, positionBetween(rows[0]?.max_position ?? null, null)],
  )
  return pageId
}

/** Writes one cell. Clearing a value deletes the row rather than storing null. */
export async function setValue(
  pageId: PageId,
  propertyId: string,
  value: PropertyValue,
): Promise<void> {
  const conn = await db()

  if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
    await conn.execute(
      `DELETE FROM db_values WHERE page_id = $1 AND property_id = $2`,
      [pageId, propertyId],
    )
    return
  }

  await conn.execute(
    `INSERT INTO db_values (page_id, property_id, value)
     VALUES ($1, $2, $3)
     ON CONFLICT (page_id, property_id) DO UPDATE SET value = excluded.value`,
    [pageId, propertyId, JSON.stringify(value)],
  )
}

export async function moveRow(
  pageId: PageId,
  before: number | null,
  after: number | null,
): Promise<void> {
  await (await db()).execute(
    `UPDATE db_rows SET position = $1 WHERE page_id = $2`,
    [positionBetween(before, after), pageId],
  )
}

/** Archiving the page is enough — listRows already filters archived out. */
export async function deleteRow(pageId: PageId): Promise<void> {
  await archivePage(pageId)
}

// ── Views ─────────────────────────────────────────────────────────────

interface ViewRow {
  id: string
  database_id: string
  name: string
  type: string
  config: string
  position: number
}

export async function listViews(databaseId: PageId): Promise<DbView[]> {
  const rows = await (await db()).select<ViewRow[]>(
    `SELECT id, database_id, name, type, config, position
     FROM db_views WHERE database_id = $1 ORDER BY position`,
    [databaseId],
  )
  return rows.map((row) => ({
    id: row.id,
    databaseId: row.database_id,
    name: row.name,
    type: row.type as ViewType,
    config: parseJson<ViewConfig>(row.config, DEFAULT_VIEW_CONFIG),
    position: row.position,
  }))
}

export async function createView(
  databaseId: PageId,
  name: string,
  type: ViewType,
  config: ViewConfig = DEFAULT_VIEW_CONFIG,
): Promise<string> {
  const id = nanoid()
  const rows = await (await db()).select<{ max_position: number | null }[]>(
    `SELECT MAX(position) AS max_position FROM db_views WHERE database_id = $1`,
    [databaseId],
  )

  await (await db()).execute(
    `INSERT INTO db_views (id, database_id, name, type, config, position)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      databaseId,
      name,
      type,
      JSON.stringify(config),
      positionBetween(rows[0]?.max_position ?? null, null),
    ],
  )
  return id
}

export async function updateView(
  id: string,
  changes: { name?: string; type?: ViewType; config?: ViewConfig },
): Promise<void> {
  const conn = await db()
  if (changes.name !== undefined) {
    await conn.execute(`UPDATE db_views SET name = $1 WHERE id = $2`, [
      changes.name,
      id,
    ])
  }
  if (changes.type !== undefined) {
    await conn.execute(`UPDATE db_views SET type = $1 WHERE id = $2`, [
      changes.type,
      id,
    ])
  }
  if (changes.config !== undefined) {
    await conn.execute(`UPDATE db_views SET config = $1 WHERE id = $2`, [
      JSON.stringify(changes.config),
      id,
    ])
  }
}

export async function deleteView(id: string): Promise<void> {
  await (await db()).execute(`DELETE FROM db_views WHERE id = $1`, [id])
}

// ── Habits ────────────────────────────────────────────────────────────

/**
 * Every logged day for one habit, as `{ '2026-08-07': 1 }`. A year of
 * daily entries is a few hundred rows, so the whole history loads at once
 * and the grid never has to page.
 */
export async function listHabitEntries(
  habitId: string,
): Promise<Record<string, number>> {
  const rows = await (await db()).select<{ day: string; count: number }[]>(
    `SELECT day, count FROM habit_entries WHERE habit_id = $1`,
    [habitId],
  )

  const counts: Record<string, number> = {}
  for (const row of rows) counts[row.day] = row.count
  return counts
}

/** Records one day. Zero deletes the row rather than storing it. */
export async function setHabitEntry(
  habitId: string,
  day: string,
  count: number,
): Promise<void> {
  const conn = await db()

  if (count <= 0) {
    await conn.execute(
      `DELETE FROM habit_entries WHERE habit_id = $1 AND day = $2`,
      [habitId, day],
    )
    return
  }

  await conn.execute(
    `INSERT INTO habit_entries (habit_id, day, count)
     VALUES ($1, $2, $3)
     ON CONFLICT (habit_id, day) DO UPDATE SET count = excluded.count`,
    [habitId, day, count],
  )
}
