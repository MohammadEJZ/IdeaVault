use crate::db::{fts_query, new_id, normalize_for_search, now_iso, slugify};
use crate::error::{err, AppResult};
use crate::markdown::{self, plain_excerpt};
use crate::models::*;
use crate::vault::Vault;
use rusqlite::{params, Connection, OptionalExtension, Row};
use std::path::PathBuf;

// ---------------------------------------------------------------- folder paths

pub fn folder_id_path(conn: &Connection, folder_id: &str) -> Option<Vec<String>> {
    let mut names: Vec<String> = Vec::new();
    let mut current = Some(folder_id.to_string());
    let mut guard = 0;
    while let Some(id) = current {
        guard += 1;
        if guard > 64 {
            break;
        }
        let row = conn
            .query_row(
                "SELECT name, parent_id FROM folders WHERE id = ?1",
                [&id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)),
            )
            .optional()
            .ok()
            .flatten();
        match row {
            Some((name, parent)) => {
                names.push(name);
                current = parent;
            }
            None => break,
        }
    }
    names.reverse();
    Some(names)
}

pub fn folder_path_string(conn: &Connection, folder_id: Option<&str>) -> String {
    match folder_id {
        Some(id) => folder_id_path(conn, id)
            .map(|p| p.join("/"))
            .unwrap_or_default(),
        None => String::new(),
    }
}

pub fn folder_descendants(conn: &Connection, root: &str) -> Vec<String> {
    let mut out = vec![root.to_string()];
    let mut frontier = vec![root.to_string()];
    let mut guard = 0;
    while !frontier.is_empty() && guard < 64 {
        guard += 1;
        let mut next = Vec::new();
        for parent in &frontier {
            let mut stmt = match conn.prepare("SELECT id FROM folders WHERE parent_id = ?1") {
                Ok(s) => s,
                Err(_) => return out,
            };
            let ids: Vec<String> = stmt
                .query_map([parent], |r| r.get::<_, String>(0))
                .map(|rows| rows.filter_map(|r| r.ok()).collect())
                .unwrap_or_default();
            for id in ids {
                if !out.contains(&id) {
                    out.push(id.clone());
                    next.push(id);
                }
            }
        }
        frontier = next;
    }
    out
}

// ---------------------------------------------------------------- row mapping

fn now() -> String {
    now_iso()
}

pub fn load_attachments(conn: &Connection, idea_id: &str) -> Vec<Attachment> {
    let mut stmt = match conn.prepare(
        "SELECT id, idea_id, filename, rel_path, mime, kind, size, sha256, created_at
         FROM attachments WHERE idea_id = ?1 ORDER BY created_at ASC",
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map([idea_id], |r| {
        Ok(Attachment {
            id: r.get(0)?,
            idea_id: r.get(1)?,
            filename: r.get(2)?,
            rel_path: r.get(3)?,
            abs_path: String::new(),
            mime: r.get(4)?,
            kind: r.get(5)?,
            size: r.get(6)?,
            sha256: r.get(7)?,
            created_at: r.get(8)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

pub fn load_tags(conn: &Connection, idea_id: &str) -> Vec<Tag> {
    let mut stmt = match conn.prepare(
        "SELECT t.id, t.name, t.color FROM tags t
         JOIN idea_tags it ON it.tag_id = t.id WHERE it.idea_id = ?1 ORDER BY t.name COLLATE NOCASE",
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map([idea_id], |r| {
        Ok(Tag {
            id: r.get(0)?,
            name: r.get(1)?,
            color: r.get(2)?,
            count: 0,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

pub fn summary_from_row(conn: &Connection, r: &Row<'_>) -> rusqlite::Result<IdeaSummary> {
    let id: String = r.get("id")?;
    let folder_id: Option<String> = r.get("folder_id")?;
    let content: String = r.get("content")?;
    let description: String = r.get("description")?;
    let excerpt = if !description.trim().is_empty() {
        description.trim().chars().take(220).collect()
    } else {
        plain_excerpt(&content, 200)
    };
    Ok(IdeaSummary {
        tags: load_tags(conn, &id),
        folder_path: folder_path_string(conn, folder_id.as_deref()),
        attachment_count: conn
            .query_row(
                "SELECT COUNT(*) FROM attachments WHERE idea_id = ?1",
                [&id],
                |r| r.get(0),
            )
            .unwrap_or(0),
        id,
        title: r.get("title")?,
        slug: r.get("slug")?,
        description,
        folder_id,
        status: r.get("status")?,
        favorite: r.get::<_, i64>("favorite")? != 0,
        priority: r.get("priority")?,
        kind: r.get("kind")?,
        cover_image: r.get("cover_image")?,
        created_at: r.get("created_at")?,
        updated_at: r.get("updated_at")?,
        archived: r.get::<_, i64>("archived")? != 0,
        deleted_at: r.get("deleted_at")?,
        is_sample: r.get::<_, i64>("is_sample").unwrap_or(0) != 0,
        excerpt: Some(excerpt),
        rank: None,
    })
}

pub const SUMMARY_COLS: &str =
    "id, title, slug, description, content, folder_id, status, favorite, priority, kind, cover_image, created_at, updated_at, archived, deleted_at, is_sample";

// ---------------------------------------------------------------- ideas

pub fn get_idea(conn: &Connection, id: &str) -> AppResult<Idea> {
    let mut stmt = conn.prepare(&format!("SELECT {SUMMARY_COLS} FROM ideas WHERE id = ?1"))?;
    let idea = stmt
        .query_row([id], |r| {
            let folder_id: Option<String> = r.get("folder_id")?;
            let idea_id: String = r.get("id")?;
            Ok(Idea {
                id: idea_id.clone(),
                title: r.get("title")?,
                slug: r.get("slug")?,
                description: r.get("description")?,
                content: r.get("content")?,
                folder_path: folder_path_string(conn, folder_id.as_deref()),
                folder_id,
                tags: load_tags(conn, &idea_id),
                status: r.get("status")?,
                favorite: r.get::<_, i64>("favorite")? != 0,
                priority: r.get("priority")?,
                kind: r.get("kind")?,
                cover_image: r.get("cover_image")?,
                created_at: r.get("created_at")?,
                updated_at: r.get("updated_at")?,
                archived: r.get::<_, i64>("archived")? != 0,
                is_sample: r.get::<_, i64>("is_sample")? != 0,
                attachments: Vec::new(),
            })
        })
        .optional()?
        .ok_or_else(|| crate::error::AppError::Msg("Idea not found".into()))?;

    let mut idea = idea;
    idea.attachments = load_attachments(conn, id);
    Ok(idea)
}

fn ensure_folder(conn: &Connection, folder_id: &Option<String>) -> AppResult<()> {
    if let Some(fid) = folder_id {
        let exists: bool = conn
            .query_row("SELECT 1 FROM folders WHERE id = ?1", [fid], |_| Ok(true))
            .optional()?
            .unwrap_or(false);
        if !exists {
            return err("Folder not found");
        }
    }
    Ok(())
}

pub fn set_idea_tags(conn: &Connection, idea_id: &str, names: &[String]) -> AppResult<()> {
    conn.execute("DELETE FROM idea_tags WHERE idea_id = ?1", [idea_id])?;
    for raw in names {
        let name = raw.trim();
        if name.is_empty() {
            continue;
        }
        let existing: Option<String> = conn
            .query_row(
                "SELECT id FROM tags WHERE name = ?1 COLLATE NOCASE",
                [name],
                |r| r.get(0),
            )
            .optional()?;
        let tag_id = match existing {
            Some(id) => id,
            None => {
                let id = new_id("tag");
                conn.execute(
                    "INSERT INTO tags(id, name, color, created_at) VALUES(?1, ?2, NULL, ?3)",
                    params![id, name, now()],
                )?;
                id
            }
        };
        conn.execute(
            "INSERT OR IGNORE INTO idea_tags(idea_id, tag_id) VALUES(?1, ?2)",
            params![idea_id, tag_id],
        )?;
    }
    Ok(())
}

pub fn rebuild_fts(conn: &Connection, idea_id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM ideas_fts WHERE idea_id = ?1", [idea_id])?;
    let row = conn
        .query_row(
            "SELECT title, description, content, folder_id FROM ideas WHERE id = ?1",
            [idea_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?,
                ))
            },
        )
        .optional()?;
    let Some((title, description, content, folder_id)) = row else {
        return Ok(());
    };
    let tags = load_tags(conn, idea_id)
        .into_iter()
        .map(|t| t.name)
        .collect::<Vec<_>>()
        .join(" ");
    let folder = folder_path_string(conn, folder_id.as_deref()).replace('/', " ");
    let attachments = load_attachments(conn, idea_id)
        .into_iter()
        .map(|a| a.filename)
        .collect::<Vec<_>>()
        .join(" ");
    conn.execute(
        "INSERT INTO ideas_fts(idea_id, title, description, content, content_joined,
            tags, folder, attachments)
         VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            idea_id,
            normalize_for_search(&title),
            normalize_for_search(&description),
            normalize_for_search(&content),
            crate::db::normalize_joined(&content),
            normalize_for_search(&tags),
            normalize_for_search(&folder),
            normalize_for_search(&attachments),
        ],
    )?;
    Ok(())
}

pub fn create_idea(
    conn: &Connection,
    vault: &Vault,
    input: &IdeaInput,
    is_sample: bool,
) -> AppResult<Idea> {
    let id = new_id("idea");
    let title = input
        .title
        .clone()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "Untitled idea".to_string());
    let status = input
        .status
        .clone()
        .filter(|s| STATUSES.contains(&s.as_str()))
        .unwrap_or_else(|| "inbox".to_string());
    ensure_folder(conn, &input.folder_id)?;
    let ts = now();
    conn.execute(
        "INSERT INTO ideas(id, title, slug, description, content, folder_id, status, favorite,
            priority, kind, cover_image, created_at, updated_at, archived, deleted_at, is_sample, file_rel)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,0,NULL,?14,'')",
        params![
            id,
            title,
            slugify(&title),
            input.description.clone().unwrap_or_default(),
            input.content.clone().unwrap_or_default(),
            input.folder_id,
            status,
            input.favorite.unwrap_or(false) as i64,
            input.priority,
            input.kind,
            input.cover_image,
            ts,
            ts,
            is_sample as i64
        ],
    )?;
    if let Some(tags) = &input.tags {
        set_idea_tags(conn, &id, tags)?;
    }
    rebuild_fts(conn, &id)?;
    sync_idea_files(conn, vault, &id)?;
    get_idea(conn, &id)
}

pub fn update_idea(
    conn: &Connection,
    vault: &Vault,
    id: &str,
    input: &IdeaInput,
) -> AppResult<Idea> {
    let existing = get_idea(conn, id)?;
    ensure_folder(conn, &input.folder_id)?;

    let title = match &input.title {
        Some(t) if !t.trim().is_empty() => t.trim().to_string(),
        Some(_) => existing.title.clone(),
        None => existing.title.clone(),
    };
    let description = input
        .description
        .clone()
        .unwrap_or(existing.description.clone());
    let content = input.content.clone().unwrap_or(existing.content.clone());
    let folder_id = if input.clear_folder {
        None
    } else {
        input.folder_id.clone().or(existing.folder_id.clone())
    };
    let status = input
        .status
        .clone()
        .filter(|s| STATUSES.contains(&s.as_str()))
        .unwrap_or(existing.status.clone());
    let favorite = input.favorite.unwrap_or(existing.favorite);
    let priority = if input.priority.is_some() {
        input.priority.clone()
    } else {
        existing.priority.clone()
    };
    let kind = if input.kind.is_some() {
        input.kind.clone()
    } else {
        existing.kind.clone()
    };
    let cover = if input.cover_image.is_some() {
        input.cover_image.clone()
    } else {
        existing.cover_image.clone()
    };
    let archived = input.archived.unwrap_or(existing.archived);
    let slug = if title != existing.title {
        slugify(&title)
    } else {
        existing.slug.clone()
    };

    conn.execute(
        "UPDATE ideas SET title=?2, slug=?3, description=?4, content=?5, folder_id=?6, status=?7,
            favorite=?8, priority=?9, kind=?10, cover_image=?11, archived=?12, updated_at=?13 WHERE id=?1",
        params![
            id,
            title,
            slug,
            description,
            content,
            folder_id,
            status,
            favorite as i64,
            priority,
            kind,
            cover,
            archived as i64,
            now()
        ],
    )?;
    if let Some(tags) = &input.tags {
        set_idea_tags(conn, id, tags)?;
    }
    rebuild_fts(conn, id)?;
    sync_idea_files(conn, vault, id)?;
    get_idea(conn, id)
}

/// Soft-delete (trash). Restorable for the session; purge removes forever.
pub fn delete_idea(conn: &Connection, vault: &Vault, id: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE ideas SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1",
        params![id, now()],
    )?;
    conn.execute("DELETE FROM ideas_fts WHERE idea_id = ?1", [id])?;
    let _ = vault;
    Ok(())
}

pub fn restore_idea(conn: &Connection, vault: &Vault, id: &str) -> AppResult<Idea> {
    conn.execute(
        "UPDATE ideas SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1",
        params![id, now()],
    )?;
    rebuild_fts(conn, id)?;
    sync_idea_files(conn, vault, id)?;
    get_idea(conn, id)
}

pub fn purge_idea(conn: &Connection, vault: &Vault, id: &str) -> AppResult<()> {
    let idea = get_idea(conn, id).ok();
    conn.execute("DELETE FROM ideas WHERE id = ?1", [id])?;
    conn.execute("DELETE FROM ideas_fts WHERE idea_id = ?1", [id])?;
    if let Some(idea) = idea {
        let rel = file_rel_for(conn, vault, &idea);
        if let Some(rel) = rel {
            let path = vault.root.join(rel);
            let _ = std::fs::remove_file(path);
            let assets = vault
                .ideas_dir()
                .join(folder_path_string(conn, idea.folder_id.as_deref()))
                .join("assets")
                .join(&idea.slug);
            let _ = std::fs::remove_dir_all(assets);
        }
    }
    Ok(())
}

pub fn duplicate_idea(conn: &Connection, vault: &Vault, id: &str) -> AppResult<Idea> {
    let src = get_idea(conn, id)?;
    let new_id_val = new_id("idea");
    let title = format!("{} (copy)", src.title);
    let ts = now();
    conn.execute(
        "INSERT INTO ideas(id, title, slug, description, content, folder_id, status, favorite,
            priority, kind, cover_image, created_at, updated_at, archived, deleted_at, is_sample, file_rel)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?12,0,NULL,?13,'')",
        params![
            new_id_val,
            title,
            slugify(&title),
            src.description,
            src.content,
            src.folder_id,
            src.status,
            src.favorite as i64,
            src.priority,
            src.kind,
            src.cover_image,
            ts,
            src.is_sample as i64
        ],
    )?;
    let names: Vec<String> = src.tags.iter().map(|t| t.name.clone()).collect();
    set_idea_tags(conn, &new_id_val, &names)?;
    rebuild_fts(conn, &new_id_val)?;
    sync_idea_files(conn, vault, &new_id_val)?;
    get_idea(conn, &new_id_val)
}

pub fn list_ideas(conn: &Connection, q: &IdeaQuery) -> AppResult<IdeaList> {
    let scope = q.scope.clone().unwrap_or_else(|| "all".into());
    let mut where_parts: Vec<String> = Vec::new();

    match scope.as_str() {
        "trashed" => where_parts.push("i.deleted_at IS NOT NULL".into()),
        "archived" => where_parts.push("i.deleted_at IS NULL AND i.archived = 1".into()),
        _ => where_parts.push("i.deleted_at IS NULL AND i.archived = 0".into()),
    }
    match scope.as_str() {
        "inbox" => where_parts.push("i.status = 'inbox'".into()),
        "favorites" => where_parts.push("i.favorite = 1".into()),
        "recent" => where_parts.push(
            "i.updated_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-14 days')".into(),
        ),
        "in_progress" => where_parts.push("i.status = 'in_progress'".into()),
        _ => {}
    }

    if let Some(s) = &q.status {
        if STATUSES.contains(&s.as_str()) {
            where_parts.push(format!("i.status = '{}'", s.replace('\'', "")));
        }
    }

    if let Some(fid) = &q.folder_id {
        if q.include_descendants {
            let ids = folder_descendants(conn, fid);
            let list = ids
                .iter()
                .map(|i| format!("'{}'", i.replace('\'', "")))
                .collect::<Vec<_>>()
                .join(",");
            where_parts.push(format!("i.folder_id IN ({list})"));
        } else {
            where_parts.push(format!("i.folder_id = '{}'", fid.replace('\'', "")));
        }
    }

    if let Some(tid) = &q.tag_id {
        where_parts.push(format!(
            "EXISTS (SELECT 1 FROM idea_tags it WHERE it.idea_id = i.id AND it.tag_id = '{}')",
            tid.replace('\'', "")
        ));
    }

    if q.has_attachments {
        where_parts.push("EXISTS (SELECT 1 FROM attachments a WHERE a.idea_id = i.id)".into());
    }
    if q.has_images {
        where_parts.push(
            "EXISTS (SELECT 1 FROM attachments a WHERE a.idea_id = i.id AND a.kind = 'image')".into(),
        );
    }
    if let Some(from) = &q.date_from {
        where_parts.push(format!("i.updated_at >= '{}'", from.replace('\'', "")));
    }
    if let Some(to) = &q.date_to {
        where_parts.push(format!("i.updated_at <= '{}'", to.replace('\'', "")));
    }
    if let Some(search) = q.search.as_ref().filter(|s| !s.trim().is_empty()) {
        let expr = fts_query(search);
        let ids: Vec<String> = {
            let mut stmt =
                conn.prepare("SELECT idea_id FROM ideas_fts WHERE ideas_fts MATCH ?1 LIMIT 5000")?;
            let rows = stmt.query_map([&expr], |r| r.get::<_, String>(0))?;
            rows.filter_map(|r| r.ok()).collect()
        };
        if ids.is_empty() {
            return Ok(IdeaList {
                items: vec![],
                total: 0,
            });
        }
        let list = ids
            .iter()
            .map(|i| format!("'{}'", i.replace('\'', "")))
            .collect::<Vec<_>>()
            .join(",");
        where_parts.push(format!("i.id IN ({list})"));
    }

    let sort = q.sort.clone().unwrap_or_else(|| "updated".into());
    let dir = if q.desc { "DESC" } else { "ASC" };
    let order = match sort.as_str() {
        "created" => format!("i.created_at {dir}"),
        "title" => format!("i.title COLLATE NOCASE {dir}"),
        "favorite" => format!("i.favorite DESC, i.updated_at {dir}"),
        "status" => format!("i.status {dir}, i.updated_at DESC"),
        _ => format!("i.updated_at {dir}"),
    };

    let where_sql = if where_parts.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_parts.join(" AND "))
    };

    let total: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM ideas i {where_sql}"),
        [],
        |r| r.get(0),
    )?;

    let limit = q.limit.unwrap_or(500).clamp(1, 5000);
    let offset = q.offset.unwrap_or(0);
    let sql = format!("SELECT {SUMMARY_COLS} FROM ideas i {where_sql} ORDER BY {order} LIMIT ?1 OFFSET ?2");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![limit, offset], |r| summary_from_row(conn, r))?;
    let items: Vec<IdeaSummary> = rows.filter_map(|r| r.ok()).collect();
    Ok(IdeaList { items, total })
}

pub fn counts(conn: &Connection) -> Counts {
    let q = |sql: &str| conn.query_row(sql, [], |r| r.get::<_, i64>(0)).unwrap_or(0);
    Counts {
        all: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL AND archived = 0"),
        inbox: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL AND archived = 0 AND status = 'inbox'"),
        favorites: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL AND favorite = 1"),
        archived: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL AND archived = 1"),
        trashed: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NOT NULL"),
        in_progress: q("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL AND status = 'in_progress'"),
    }
}

// ---------------------------------------------------------------- folders

pub fn list_folders(conn: &Connection) -> Vec<Folder> {
    let mut stmt = match conn.prepare(
        "SELECT id, name, parent_id, color, icon, sort_order, created_at, updated_at
         FROM folders ORDER BY sort_order ASC, name COLLATE NOCASE ASC",
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    let rows: Vec<Folder> = stmt
        .query_map([], |r| {
            let id: String = r.get(0)?;
            let parent_id: Option<String> = r.get(2)?;
            Ok(Folder {
                id,
                name: r.get(1)?,
                parent_id,
                color: r.get(3)?,
                icon: r.get(4)?,
                sort_order: r.get(5)?,
                path: String::new(),
                idea_count: 0,
                total_count: 0,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })
        .map(|rows| rows.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();

    rows.into_iter()
        .map(|mut f| {
            f.path = folder_id_path(conn, &f.id).unwrap_or_default().join("/");
            f.idea_count = conn
                .query_row(
                    "SELECT COUNT(*) FROM ideas WHERE folder_id = ?1 AND deleted_at IS NULL AND archived = 0",
                    [&f.id],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            let ids = folder_descendants(conn, &f.id);
            let list = ids
                .iter()
                .map(|i| format!("'{}'", i.replace('\'', "")))
                .collect::<Vec<_>>()
                .join(",");
            f.total_count = conn
                .query_row(
                    &format!("SELECT COUNT(*) FROM ideas WHERE folder_id IN ({list}) AND deleted_at IS NULL AND archived = 0"),
                    [],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            f
        })
        .collect()
}

pub fn create_folder(conn: &Connection, name: &str, parent_id: Option<String>, color: Option<String>) -> AppResult<Folder> {
    let name = name.trim();
    if name.is_empty() {
        return err("Folder name is required");
    }
    if let Some(p) = &parent_id {
        let exists: bool = conn
            .query_row("SELECT 1 FROM folders WHERE id = ?1", [p], |_| Ok(true))
            .optional()?
            .unwrap_or(false);
        if !exists {
            return err("Parent folder not found");
        }
    }
    let id = new_id("folder");
    let ts = now();
    conn.execute(
        "INSERT INTO folders(id, name, parent_id, color, icon, sort_order, created_at, updated_at)
         VALUES(?1, ?2, ?3, ?4, NULL, ?5, ?6, ?6)",
        params![id, name, parent_id, color, now_millis(), ts],
    )?;
    Ok(list_folders(conn).into_iter().find(|f| f.id == id).unwrap_or(Folder {
        id: "".into(),
        name: name.to_string(),
        parent_id: None,
        color: None,
        icon: None,
        sort_order: 0,
        path: name.to_string(),
        idea_count: 0,
        total_count: 0,
        created_at: ts.clone(),
        updated_at: ts,
    }))
}

fn now_millis() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

pub fn update_folder(
    conn: &Connection,
    vault: &Vault,
    id: &str,
    name: Option<String>,
    parent_id: Option<String>,
    clear_parent: bool,
    color: Option<String>,
) -> AppResult<()> {
    let old_parent: Option<String> = conn
        .query_row("SELECT parent_id FROM folders WHERE id = ?1", [id], |r| r.get(0))
        .optional()?
        .unwrap_or(None);
    if clear_parent || parent_id.is_some() {
        let target = if clear_parent { None } else { parent_id.clone() };
        if let Some(t) = &target {
            if t == id {
                return err("A folder cannot be moved into itself");
            }
            let descendants = folder_descendants(conn, id);
            if descendants.contains(t) {
                return err("A folder cannot be moved into one of its subfolders");
            }
            let exists: bool = conn
                .query_row("SELECT 1 FROM folders WHERE id = ?1", [t], |_| Ok(true))
                .optional()?
                .unwrap_or(false);
            if !exists {
                return err("Target folder not found");
            }
        }
    }
    if let Some(n) = &name {
        if n.trim().is_empty() {
            return err("Folder name is required");
        }
        conn.execute(
            "UPDATE folders SET name = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, n.trim(), now()],
        )?;
    }
    if clear_parent || parent_id.is_some() {
        let target = if clear_parent { parent_id_placeholder(None) } else { parent_id.clone() };
        conn.execute(
            "UPDATE folders SET parent_id = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, target, now()],
        )?;
    }
    if let Some(c) = &color {
        let value = if c.is_empty() { None } else { Some(c.clone()) };
        conn.execute("UPDATE folders SET color = ?2 WHERE id = ?1", params![id, value])?;
    }
    let _ = old_parent;
    // Re-sync the affected subtree so the on-disk folder layout matches the database.
    resync_subtree(conn, vault, id)?;
    Ok(())
}

fn parent_id_placeholder(v: Option<String>) -> Option<String> {
    v
}

pub fn delete_folder(conn: &Connection, _vault: &Vault, id: &str, move_to: Option<String>) -> AppResult<()> {
    if let Some(target) = &move_to {
        let exists: bool = conn
            .query_row("SELECT 1 FROM folders WHERE id = ?1", [target], |_| Ok(true))
            .optional()?
            .unwrap_or(false);
        if !exists {
            return err("Target folder not found");
        }
    }
    let ids = folder_descendants(conn, id);
    let list = ids
        .iter()
        .map(|i| format!("'{}'", i.replace('\'', "")))
        .collect::<Vec<_>>()
        .join(",");
    conn.execute(
        &format!("UPDATE ideas SET folder_id = ?1 WHERE folder_id IN ({list})"),
        params![move_to],
    )?;
    conn.execute("DELETE FROM folders WHERE id = ?1", [id])?;
    Ok(())
}

pub fn move_ideas(conn: &Connection, ids: &[String], folder_id: Option<String>) -> AppResult<()> {
    if let Some(f) = &folder_id {
        ensure_folder(conn, &Some(f.clone()))?;
    }
    for id in ids {
        conn.execute(
            "UPDATE ideas SET folder_id = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, folder_id, now()],
        )?;
    }
    Ok(())
}

// ---------------------------------------------------------------- tags

pub fn list_tags(conn: &Connection) -> Vec<Tag> {
    let mut stmt = match conn.prepare(
        "SELECT t.id, t.name, t.color, COUNT(it.idea_id) AS c
         FROM tags t LEFT JOIN idea_tags it ON it.tag_id = t.id
         LEFT JOIN ideas i ON i.id = it.idea_id AND i.deleted_at IS NULL
         GROUP BY t.id ORDER BY c DESC, t.name COLLATE NOCASE ASC",
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map([], |r| {
        Ok(Tag {
            id: r.get(0)?,
            name: r.get(1)?,
            color: r.get(2)?,
            count: r.get(3)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

pub fn rename_tag(conn: &Connection, id: &str, name: &str) -> AppResult<()> {
    let name = name.trim();
    if name.is_empty() {
        return err("Tag name is required");
    }
    conn.execute("UPDATE tags SET name = ?2 WHERE id = ?1", params![id, name])?;
    let affected: Vec<String> = {
        let mut stmt = conn.prepare("SELECT idea_id FROM idea_tags WHERE tag_id = ?1")?;
        let rows = stmt.query_map([id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    for idea in affected {
        rebuild_fts(conn, &idea)?;
    }
    Ok(())
}

pub fn set_tag_color(conn: &Connection, id: &str, color: Option<String>) -> AppResult<()> {
    conn.execute("UPDATE tags SET color = ?2 WHERE id = ?1", params![id, color])?;
    Ok(())
}

pub fn delete_tag(conn: &Connection, id: &str) -> AppResult<()> {
    let affected: Vec<String> = {
        let mut stmt = conn.prepare("SELECT idea_id FROM idea_tags WHERE tag_id = ?1")?;
        let rows = stmt.query_map([id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    conn.execute("DELETE FROM tags WHERE id = ?1", [id])?;
    for idea in affected {
        rebuild_fts(conn, &idea)?;
    }
    Ok(())
}

// ---------------------------------------------------------------- markdown sync

pub fn file_rel_for(conn: &Connection, _vault: &Vault, idea: &Idea) -> Option<String> {
    let stored: Option<String> = conn
        .query_row("SELECT file_rel FROM ideas WHERE id = ?1", [&idea.id], |r| r.get(0))
        .ok()?;
    if let Some(s) = stored {
        if !s.is_empty() {
            return Some(s);
        }
    }
    let folder = folder_path_string(conn, idea.folder_id.as_deref());
    let rel = if folder.is_empty() {
        format!("Ideas/{}.md", idea.slug)
    } else {
        format!("Ideas/{folder}/{}.md", idea.slug)
    };
    Some(rel)
}

pub fn sync_idea_files(conn: &Connection, vault: &Vault, idea_id: &str) -> AppResult<()> {
    let idea = get_idea(conn, idea_id)?;
    let folder = folder_path_string(conn, idea.folder_id.as_deref());
    let dir = if folder.is_empty() {
        vault.ideas_dir()
    } else {
        vault.ideas_dir().join(folder.replace('/', std::path::MAIN_SEPARATOR_STR))
    };
    std::fs::create_dir_all(&dir)?;

    let desired_rel = {
        let name = format!("{}.md", idea.slug);
        let rel = if folder.is_empty() {
            format!("Ideas/{name}")
        } else {
            format!("Ideas/{folder}/{name}")
        };
        rel
    };
    let desired_path = vault.root.join(&desired_rel);

    let stored: Option<String> = conn
        .query_row("SELECT file_rel FROM ideas WHERE id = ?1", [idea_id], |r| r.get(0))
        .optional()?
        .unwrap_or(None);

    if let Some(old) = stored.as_deref().filter(|s| !s.is_empty()) {
        if old != desired_rel {
            let old_path = vault.root.join(old);
            if old_path.exists() && !desired_path.exists() {
                if let Some(p) = desired_path.parent() {
                    std::fs::create_dir_all(p)?;
                }
                let _ = std::fs::rename(&old_path, &desired_path);
            }
        }
    }

    // avoid clobbering another idea that already owns this filename
    let mut final_path = desired_path.clone();
    let mut final_rel = desired_rel.clone();
    if final_path.exists() {
        let mut probe: Option<String> = conn
            .query_row(
                "SELECT id FROM ideas WHERE file_rel = ?1 AND id != ?2",
                params![final_rel, idea_id],
                |r| r.get(0),
            )
            .optional()?;
        let mut n = 2;
        while probe.is_some() && n < 1000 {
            let name = format!("{}-{}.md", idea.slug, n);
            final_rel = if folder.is_empty() {
                format!("Ideas/{name}")
            } else {
                format!("Ideas/{folder}/{name}")
            };
            final_path = vault.root.join(&final_rel);
            probe = conn
                .query_row(
                    "SELECT id FROM ideas WHERE file_rel = ?1 AND id != ?2",
                    params![final_rel, idea_id],
                    |r| r.get(0),
                )
                .optional()?;
            n += 1;
        }
    }

    let md = markdown::to_markdown(&idea, &folder);
    write_atomic(&final_path, &md)?;
    conn.execute(
        "UPDATE ideas SET file_rel = ?2 WHERE id = ?1",
        params![idea_id, final_rel],
    )?;
    Ok(())
}

pub fn write_atomic(path: &PathBuf, content: &str) -> AppResult<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("md.tmp");
    std::fs::write(&tmp, content)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

pub fn resync_subtree(conn: &Connection, vault: &Vault, folder_id: &str) -> AppResult<()> {
    let ids = folder_descendants(conn, folder_id);
    let list = ids
        .iter()
        .map(|i| format!("'{}'", i.replace('\'', "")))
        .collect::<Vec<_>>()
        .join(",");
    let idea_ids: Vec<String> = {
        let mut stmt = conn.prepare(&format!("SELECT id FROM ideas WHERE folder_id IN ({list})"))?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    for id in idea_ids {
        sync_idea_files(conn, vault, &id)?;
    }
    Ok(())
}

pub fn rebuild_all_files(conn: &Connection, vault: &Vault) -> AppResult<i64> {
    let ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM ideas")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let mut count = 0;
    for id in ids {
        rebuild_fts(conn, &id)?;
        sync_idea_files(conn, vault, &id)?;
        count += 1;
    }
    Ok(count)
}

// ---------------------------------------------------------------- import / export

pub fn import_markdown_dir(conn: &Connection, vault: &Vault, root: &std::path::Path) -> AppResult<i64> {
    let mut imported = 0;
    for entry in walkdir::WalkDir::new(root)
        .max_depth(12)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if ext != "md" && ext != "markdown" && ext != "txt" {
            continue;
        }
        let raw = match std::fs::read_to_string(path) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let parsed = markdown::parse_markdown(&raw);
        let title = parsed
            .title
            .clone()
            .or_else(|| path.file_stem().map(|s| s.to_string_lossy().to_string()))
            .unwrap_or_else(|| "Imported idea".into());

        // Recreate folder hierarchy relative to the import root.
        let mut parent: Option<String> = None;
        if let Ok(rel) = path.strip_prefix(root) {
            if let Some(parent_dir) = rel.parent() {
                for comp in parent_dir.components() {
                    let name = comp.as_os_str().to_string_lossy().to_string();
                    if name.is_empty() || name == "." {
                        continue;
                    }
                    let existing: Option<String> = conn
                        .query_row(
                            "SELECT id FROM folders WHERE name = ?1 AND parent_id IS ?2",
                            params![name, parent],
                            |r| r.get(0),
                        )
                        .optional()?;
                    parent = Some(match existing {
                        Some(id) => id,
                        None => {
                            let f = create_folder(conn, &name, parent.clone(), None)?;
                            f.id
                        }
                    });
                }
            }
        }

        let status = parsed
            .status
            .clone()
            .filter(|s| STATUSES.contains(&s.as_str()))
            .unwrap_or_else(|| "inbox".into());
        let input = IdeaInput {
            title: Some(title),
            description: parsed.description.clone(),
            content: Some(parsed.body.clone()),
            folder_id: parent,
            status: Some(status),
            favorite: Some(parsed.favorite),
            tags: Some(parsed.tags.clone()),
            ..Default::default()
        };
        create_idea(conn, vault, &input, false)?;
        imported += 1;
    }
    Ok(imported)
}

pub fn export_markdown_bundle(vault: &Vault, target: &std::path::Path) -> AppResult<i64> {
    std::fs::create_dir_all(target)?;
    let mut copied = 0;
    for entry in walkdir::WalkDir::new(vault.ideas_dir())
        .into_iter()
        .filter_map(|e| e.ok())
    {
        if entry.file_type().is_file() {
            let rel = entry.path().strip_prefix(vault.ideas_dir()).unwrap_or(entry.path());
            let dest = target.join(rel);
            if let Some(p) = dest.parent() {
                std::fs::create_dir_all(p)?;
            }
            std::fs::copy(entry.path(), &dest)?;
            copied += 1;
        }
    }
    Ok(copied)
}

pub fn clear_samples(conn: &Connection, vault: &Vault) -> AppResult<i64> {
    let ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM ideas WHERE is_sample = 1")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let mut n = 0;
    for id in ids {
        purge_idea(conn, vault, &id)?;
        n += 1;
    }
    Ok(n)
}
