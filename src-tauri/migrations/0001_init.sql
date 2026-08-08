-- Nopen — initial schema.
-- Foreign keys are enabled by sqlx at connection time, not here: a
-- `PRAGMA foreign_keys` inside a migration transaction is a no-op.

-- ── Pages ────────────────────────────────────────────────────────────
-- One row per document in the sidebar tree. A database is a page with
-- is_database = 1, and each of its rows is itself a page whose parent
-- is that database — so any row opens as a full document, like Notion.
CREATE TABLE pages (
    id          TEXT PRIMARY KEY,
    parent_id   TEXT    REFERENCES pages(id) ON DELETE CASCADE,
    title       TEXT    NOT NULL DEFAULT '',
    icon        TEXT,
    cover       TEXT,
    -- The ProseMirror document, as JSON. Every node carries its own
    -- block id, so blocks stay individually addressable (for links and
    -- future sync) without paying for a table row per block.
    doc         TEXT    NOT NULL DEFAULT '{"type":"doc","content":[]}',
    -- Flattened text, rewritten on save solely to feed the search index.
    plain_text  TEXT    NOT NULL DEFAULT '',
    -- Fractional index: inserting between two siblings never renumbers
    -- the rest of the list.
    position    REAL    NOT NULL DEFAULT 0,
    is_database INTEGER NOT NULL DEFAULT 0,
    archived    INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_pages_parent   ON pages(parent_id, position);
CREATE INDEX idx_pages_archived ON pages(archived);

-- ── Search ───────────────────────────────────────────────────────────
-- External-content FTS5: the index stores no copy of the text, it just
-- points back into `pages`, and the triggers below keep it honest.
CREATE VIRTUAL TABLE pages_fts USING fts5(
    title,
    plain_text,
    content='pages',
    content_rowid='rowid',
    tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER pages_fts_insert AFTER INSERT ON pages BEGIN
    INSERT INTO pages_fts(rowid, title, plain_text)
    VALUES (new.rowid, new.title, new.plain_text);
END;

CREATE TRIGGER pages_fts_delete AFTER DELETE ON pages BEGIN
    INSERT INTO pages_fts(pages_fts, rowid, title, plain_text)
    VALUES ('delete', old.rowid, old.title, old.plain_text);
END;

CREATE TRIGGER pages_fts_update AFTER UPDATE ON pages BEGIN
    INSERT INTO pages_fts(pages_fts, rowid, title, plain_text)
    VALUES ('delete', old.rowid, old.title, old.plain_text);
    INSERT INTO pages_fts(rowid, title, plain_text)
    VALUES (new.rowid, new.title, new.plain_text);
END;

-- ── Backlinks ────────────────────────────────────────────────────────
-- Rebuilt for a page whenever that page is saved.
CREATE TABLE page_links (
    source_page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    target_page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    block_id       TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (source_page_id, target_page_id, block_id)
);

CREATE INDEX idx_links_target ON page_links(target_page_id);

-- ── Databases ────────────────────────────────────────────────────────
-- Columns. `config` holds the type-specific extras: select options,
-- number format, date format, relation target, and so on.
CREATE TABLE db_properties (
    id       TEXT PRIMARY KEY,
    page_id  TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    name     TEXT NOT NULL,
    type     TEXT NOT NULL,
    config   TEXT NOT NULL DEFAULT '{}',
    position REAL NOT NULL DEFAULT 0
);

CREATE INDEX idx_props_db ON db_properties(page_id, position);

-- Row membership and ordering. The row's content lives in `pages`.
CREATE TABLE db_rows (
    page_id     TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
    database_id TEXT NOT NULL    REFERENCES pages(id) ON DELETE CASCADE,
    position    REAL NOT NULL DEFAULT 0
);

CREATE INDEX idx_rows_db ON db_rows(database_id, position);

-- Cell values, one row per filled cell. Key/value rather than real
-- columns, because the user defines the schema at runtime.
CREATE TABLE db_values (
    page_id     TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    property_id TEXT NOT NULL REFERENCES db_properties(id) ON DELETE CASCADE,
    value       TEXT NOT NULL DEFAULT 'null',
    PRIMARY KEY (page_id, property_id)
);

CREATE INDEX idx_values_prop ON db_values(property_id);

-- Saved views over a database: table, board, list or calendar, each
-- with its own filters, sorts, grouping and column visibility.
CREATE TABLE db_views (
    id          TEXT PRIMARY KEY,
    database_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    name        TEXT NOT NULL DEFAULT 'Table',
    type        TEXT NOT NULL DEFAULT 'table',
    config      TEXT NOT NULL DEFAULT '{}',
    position    REAL NOT NULL DEFAULT 0
);

CREATE INDEX idx_views_db ON db_views(database_id, position);

-- ── Misc ─────────────────────────────────────────────────────────────
CREATE TABLE app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
