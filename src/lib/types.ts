/** Domain types shared by the editor, the sidebar and the database views. */

export type PageId = string

/** A ProseMirror document. Kept loose — TipTap owns the real shape. */
export interface Doc {
  type: 'doc'
  content?: unknown[]
}

export const EMPTY_DOC: Doc = { type: 'doc', content: [] }

export interface Page {
  id: PageId
  parentId: PageId | null
  title: string
  icon: string | null
  cover: string | null
  position: number
  isDatabase: boolean
  archived: boolean
  createdAt: number
  updatedAt: number
}

/** A page plus its body. Loaded only for the page actually being viewed. */
export interface PageContent extends Page {
  doc: Doc
}

/** A page and its children, as consumed by the sidebar. */
export interface PageNode extends Page {
  children: PageNode[]
}

// ── Databases ─────────────────────────────────────────────────────────

export type PropertyType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi_select'
  | 'date'
  | 'checkbox'
  | 'url'
  | 'email'
  | 'relation'

export interface SelectOption {
  id: string
  name: string
  color: string
}

/** Type-specific extras. Only the keys relevant to `type` are ever set. */
export interface PropertyConfig {
  options?: SelectOption[]
  /** Decimal places for `number`. */
  precision?: number
  /** Rendering hint for `number`: plain, percent, or a currency code. */
  format?: string
  /** Target database for `relation`. */
  relationTo?: PageId
}

export interface DbProperty {
  id: string
  /** The database page this column belongs to. */
  pageId: PageId
  name: string
  type: PropertyType
  config: PropertyConfig
  position: number
}

/** A cell value. `null` means empty. */
export type PropertyValue =
  | string
  | number
  | boolean
  | string[]
  | null

export type ViewType = 'table' | 'board' | 'list' | 'calendar'

export type FilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'is_empty'
  | 'is_not_empty'
  | 'greater_than'
  | 'less_than'
  | 'on_or_before'
  | 'on_or_after'

export interface Filter {
  propertyId: string
  operator: FilterOperator
  value: PropertyValue
}

export interface Sort {
  propertyId: string
  direction: 'asc' | 'desc'
}

export interface ViewConfig {
  filters: Filter[]
  sorts: Sort[]
  /** Property to group by. Required by `board`, ignored elsewhere. */
  groupBy?: string
  /** Date property to lay out on. Required by `calendar`. */
  dateProperty?: string
  hiddenProperties: string[]
}

export const DEFAULT_VIEW_CONFIG: ViewConfig = {
  filters: [],
  sorts: [],
  hiddenProperties: [],
}

export interface DbView {
  id: string
  databaseId: PageId
  name: string
  type: ViewType
  config: ViewConfig
  position: number
}

/** One database row: the page it lives in, plus its cell values. */
export interface DbRow {
  page: Page
  values: Record<string, PropertyValue>
}

// ── Search ────────────────────────────────────────────────────────────

export interface SearchHit {
  id: PageId
  title: string
  icon: string | null
  /** Surrounding text with the match marked by … sentinels. */
  snippet: string
}
