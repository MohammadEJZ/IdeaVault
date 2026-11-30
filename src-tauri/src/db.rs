use crate::error::AppResult;
use rusqlite::Connection;
use std::path::Path;

pub const SCHEMA_VERSION: i64 = 2;

pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub fn new_id(prefix: &str) -> String {
    format!("{}_{}", prefix, uuid::Uuid::new_v4().simple())
}

pub fn open(path: &Path) -> AppResult<Connection> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.pragma_update(None, "temp_store", "MEMORY")?;
    conn.busy_timeout(std::time::Duration::from_secs(10))?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
            color TEXT,
            icon TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ideas (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            slug TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            content TEXT NOT NULL DEFAULT '',
            folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'inbox',
            favorite INTEGER NOT NULL DEFAULT 0,
            priority TEXT,
            kind TEXT,
            cover_image TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            archived INTEGER NOT NULL DEFAULT 0,
            deleted_at TEXT,
            is_sample INTEGER NOT NULL DEFAULT 0,
            file_rel TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_ideas_folder ON ideas(folder_id);
        CREATE INDEX IF NOT EXISTS idx_ideas_updated ON ideas(updated_at);
        CREATE INDEX IF NOT EXISTS idx_ideas_status ON ideas(status);

        CREATE TABLE IF NOT EXISTS tags (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            color TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS idea_tags (
            idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
            tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (idea_id, tag_id)
        );
        CREATE INDEX IF NOT EXISTS idx_idea_tags_tag ON idea_tags(tag_id);

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            rel_path TEXT NOT NULL,
            mime TEXT NOT NULL DEFAULT '',
            kind TEXT NOT NULL DEFAULT 'file',
            size INTEGER NOT NULL DEFAULT 0,
            sha256 TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_attachments_idea ON attachments(idea_id);

        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'backlog',
            priority TEXT NOT NULL DEFAULT 'medium',
            idea_id TEXT REFERENCES ideas(id) ON DELETE SET NULL,
            folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
            due_at TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            completed_at TEXT,
            archived INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_tasks_idea ON tasks(idea_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status, sort_order);

        CREATE VIRTUAL TABLE IF NOT EXISTS ideas_fts USING fts5(
            idea_id UNINDEXED,
            title,
            description,
            content,
            content_joined,
            tags,
            folder,
            attachments,
            tokenize = 'unicode61 remove_diacritics 2'
        );
        "#,
    )?;

    // Column-level migrations for older vaults (idempotent).
    let has_archived: bool = conn
        .prepare("SELECT archived FROM tasks LIMIT 0")
        .is_ok();
    if !has_archived {
        let _ = conn.execute("ALTER TABLE tasks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0", []);
    }

    let current: i64 = conn
        .query_row("SELECT value FROM meta WHERE key = 'schema_version'", [], |r| {
            r.get::<_, String>(0)
        })
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);

    if current < SCHEMA_VERSION {
        // v2 added `content_joined` (text with ZWNJ/ZWJ removed) so that a query typed without
        // a half-space still matches Persian text written with one. An FTS5 table cannot gain a
        // column in place, so it is recreated and flagged for rebuild.
        if current >= 1 && current < 2 {
            conn.execute_batch(
                "DROP TABLE IF EXISTS ideas_fts;
                 CREATE VIRTUAL TABLE ideas_fts USING fts5(
                     idea_id UNINDEXED, title, description, content, content_joined,
                     tags, folder, attachments,
                     tokenize = 'unicode61 remove_diacritics 2'
                 );",
            )?;
            set_meta(conn, "fts_dirty", "1")?;
        }
        conn.execute(
            "INSERT INTO meta(key, value) VALUES('schema_version', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [SCHEMA_VERSION.to_string()],
        )?;
    }
    Ok(())
}

pub fn get_meta(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row("SELECT value FROM meta WHERE key = ?1", [key], |r| r.get(0))
        .ok()
}

pub fn set_meta(conn: &Connection, key: &str, value: &str) -> AppResult<()> {
    conn.execute(
        "INSERT INTO meta(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [key, value],
    )?;
    Ok(())
}

/// Normalize text for full-text indexing: Persian/Arabic variants, ZWNJ, diacritics.
pub fn normalize_for_search(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let c = match ch {
            '\u{200c}' | '\u{200d}' | '\u{0640}' => ' ', // ZWNJ / ZWJ / tatweel
            '\u{064a}' | '\u{0649}' => 'ی',              // Arabic yeh -> Persian yeh
            '\u{0643}' => 'ک',                           // Arabic kaf -> Persian kaf
            '\u{0629}' => 'ه',                           // teh marbuta -> heh
            '\u{0623}' | '\u{0625}' | '\u{0622}' => 'ا',
            '\u{0624}' => 'و',
            '\u{06c0}' => 'ه',
            c if ('\u{064b}'..='\u{065f}').contains(&c) => continue, // harakat
            c if c.is_control() && c != '\n' && c != '\t' => ' ',
            c => c,
        };
        out.push(c);
    }
    out
}

/// Same as [`normalize_for_search`] but closes the gaps left by joiners, so that
/// `میسازم` (no half-space) matches `می‌سازم` (with one).
pub fn normalize_joined(input: &str) -> String {
    let without_joiners: String = input
        .chars()
        .filter(|c| !matches!(c, '\u{200c}' | '\u{200d}' | '\u{0640}'))
        .collect();
    normalize_for_search(&without_joiners)
}

fn fts_terms(text: &str) -> String {
    let tokens: Vec<String> = text
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| !t.is_empty())
        .map(|t| format!("\"{}\"*", t.replace('"', "")))
        .collect();
    if tokens.is_empty() {
        "\"\"".to_string()
    } else {
        tokens.join(" AND ")
    }
}

/// Build an FTS5 MATCH expression that is safe and forgiving.
pub fn fts_query(raw: &str) -> String {
    let with_joiners = fts_terms(&normalize_for_search(raw));
    let joined = fts_terms(&normalize_joined(raw));
    if with_joiners == joined {
        with_joiners
    } else {
        format!("({with_joiners}) OR ({joined})")
    }
}

pub fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '-',
            c if (c as u32) < 32 => '-',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').trim();
    if trimmed.is_empty() {
        "untitled".to_string()
    } else {
        trimmed.chars().take(120).collect()
    }
}

pub fn slugify(title: &str) -> String {
    let mut out = String::new();
    let mut last_dash = true;
    for ch in title.chars() {
        let is_word = ch.is_alphanumeric();
        if is_word {
            for c in ch.to_lowercase() {
                if c.is_alphanumeric() || !c.is_ascii() {
                    out.push(c);
                }
            }
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        format!("idea-{}", &uuid::Uuid::new_v4().simple().to_string()[..8])
    } else {
        trimmed.chars().take(72).collect()
    }
}

pub fn dir_size(path: &Path) -> i64 {
    if !path.exists() {
        return 0;
    }
    walkdir::WalkDir::new(path)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file())
        .filter_map(|e| e.metadata().ok())
        .map(|m| m.len() as i64)
        .sum()
}
