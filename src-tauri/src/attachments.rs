use crate::db::{new_id, now_iso, sanitize_filename};
use crate::error::{err, AppResult};
use crate::models::Attachment;
use crate::repo::{folder_path_string, get_idea, rebuild_fts, sync_idea_files};
use crate::vault::Vault;
use rusqlite::{params, Connection, OptionalExtension};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

pub fn kind_for(ext: &str) -> &'static str {
    match ext {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "bmp" | "avif" | "ico" => "image",
        "pdf" => "pdf",
        "mp3" | "wav" | "ogg" | "m4a" | "flac" | "aac" => "audio",
        "mp4" | "mov" | "webm" | "mkv" | "avi" => "video",
        "md" | "markdown" | "txt" | "log" => "text",
        "doc" | "docx" | "rtf" | "odt" => "document",
        "xls" | "xlsx" | "csv" | "ods" => "sheet",
        "zip" | "rar" | "7z" | "tar" | "gz" => "archive",
        _ => "file",
    }
}

pub fn mime_for(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "txt" | "log" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "json" => "application/json",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        "mov" => "video/quicktime",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "zip" => "application/zip",
        _ => "application/octet-stream",
    }
}

fn sha256_file(path: &Path) -> std::io::Result<String> {
    use std::io::Read;
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

/// Directory (relative to the vault) that holds an idea's assets.
pub fn assets_rel_dir(conn: &Connection, idea_id: &str, slug: &str, folder_id: Option<&str>) -> String {
    let folder = folder_path_string(conn, folder_id);
    if folder.is_empty() {
        format!("Ideas/assets/{slug}")
    } else {
        format!("Ideas/{folder}/assets/{slug}")
    }
}

pub fn add_attachment(
    conn: &Connection,
    vault: &Vault,
    idea_id: &str,
    source: &Path,
    filename_override: Option<String>,
) -> AppResult<Attachment> {
    if !source.is_file() {
        return err("File not found");
    }
    let idea = get_idea(conn, idea_id)?;
    let original = filename_override
        .or_else(|| source.file_name().map(|f| f.to_string_lossy().to_string()))
        .unwrap_or_else(|| "attachment".into());
    let filename = sanitize_filename(&original);
    let ext = Path::new(&filename)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let rel_dir = assets_rel_dir(conn, &idea.id, &idea.slug, idea.folder_id.as_deref());
    let abs_dir = vault.root.join(rel_dir.replace('/', std::path::MAIN_SEPARATOR_STR));
    std::fs::create_dir_all(&abs_dir)?;

    let hash = sha256_file(source)?;

    // Reuse an identical file that is already stored for this idea.
    if let Some(existing) = conn
        .query_row(
            "SELECT id, filename, rel_path, mime, kind, size, sha256, created_at FROM attachments
             WHERE idea_id = ?1 AND sha256 = ?2 LIMIT 1",
            params![idea_id, hash],
            |r| {
                Ok(Attachment {
                    id: r.get(0)?,
                    idea_id: idea_id.to_string(),
                    filename: r.get(1)?,
                    rel_path: r.get(2)?,
                    abs_path: String::new(),
                    mime: r.get(3)?,
                    kind: r.get(4)?,
                    size: r.get(5)?,
                    sha256: r.get(6)?,
                    created_at: r.get(7)?,
                })
            },
        )
        .optional()?
    {
        let mut a = existing;
        a.abs_path = vault
            .root
            .join(a.rel_path.replace('/', std::path::MAIN_SEPARATOR_STR))
            .to_string_lossy()
            .to_string();
        return Ok(a);
    }

    // Never overwrite: pick a free filename.
    let stem = Path::new(&filename)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let mut final_name = filename.clone();
    let mut n = 1;
    while abs_dir.join(&final_name).exists() {
        final_name = if ext.is_empty() {
            format!("{stem} ({n})")
        } else {
            format!("{stem} ({n}).{ext}")
        };
        n += 1;
        if n > 500 {
            final_name = format!("{stem}-{}.{ext}", &new_id("a")[2..10]);
            break;
        }
    }
    let dest = abs_dir.join(&final_name);
    std::fs::copy(source, &dest)?;
    let size = std::fs::metadata(&dest).map(|m| m.len() as i64).unwrap_or(0);
    let rel_path = format!("{rel_dir}/{final_name}");

    let id = new_id("att");
    conn.execute(
        "INSERT INTO attachments(id, idea_id, filename, rel_path, mime, kind, size, sha256, created_at)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            id,
            idea_id,
            final_name,
            rel_path,
            mime_for(&ext),
            kind_for(&ext),
            size,
            hash,
            now_iso()
        ],
    )?;

    // First image becomes the cover when there is none.
    let kind = kind_for(&ext);
    let has_cover: bool = conn
        .query_row(
            "SELECT cover_image FROM ideas WHERE id = ?1",
            [idea_id],
            |r| Ok(r.get::<_, Option<String>>(0)?.is_some()),
        )
        .unwrap_or(false);
    if kind == "image" && !has_cover {
        conn.execute(
            "UPDATE ideas SET cover_image = ?2 WHERE id = ?1",
            params![idea_id, rel_path],
        )?;
    }

    rebuild_fts(conn, idea_id)?;
    sync_idea_files(conn, vault, idea_id)?;

    Ok(Attachment {
        id,
        idea_id: idea_id.to_string(),
        filename: final_name,
        abs_path: dest.to_string_lossy().to_string(),
        rel_path,
        mime: mime_for(&ext).to_string(),
        kind: kind.to_string(),
        size,
        sha256: hash,
        created_at: now_iso(),
    })
}

pub fn get_attachment(conn: &Connection, vault: &Vault, id: &str) -> AppResult<Attachment> {
    let a = conn
        .query_row(
            "SELECT id, idea_id, filename, rel_path, mime, kind, size, sha256, created_at
             FROM attachments WHERE id = ?1",
            [id],
            |r| {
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
            },
        )
        .optional()?
        .ok_or_else(|| crate::error::AppError::Msg("Attachment not found".into()))?;
    let mut a = a;
    a.abs_path = vault
        .root
        .join(a.rel_path.replace('/', std::path::MAIN_SEPARATOR_STR))
        .to_string_lossy()
        .to_string();
    Ok(a)
}

pub fn remove_attachment(conn: &Connection, vault: &Vault, id: &str) -> AppResult<()> {
    let a = get_attachment(conn, vault, id)?;
    conn.execute("DELETE FROM attachments WHERE id = ?1", [id])?;
    let path = PathBuf::from(&a.abs_path);
    if path.exists() {
        let _ = std::fs::remove_file(&path);
    }
    conn.execute(
        "UPDATE ideas SET cover_image = NULL WHERE id = ?1 AND cover_image = ?2",
        params![a.idea_id, a.rel_path],
    )?;
    rebuild_fts(conn, &a.idea_id)?;
    sync_idea_files(conn, vault, &a.idea_id)?;
    Ok(())
}

pub fn rename_attachment(conn: &Connection, vault: &Vault, id: &str, new_name: &str) -> AppResult<Attachment> {
    let a = get_attachment(conn, vault, id)?;
    let safe = sanitize_filename(new_name);
    let old_path = PathBuf::from(&a.abs_path);
    let dir = old_path.parent().map(|p| p.to_path_buf()).unwrap_or_default();
    let dest = dir.join(&safe);
    if dest != old_path {
        if dest.exists() {
            return err("A file with that name already exists here");
        }
        std::fs::rename(&old_path, &dest)?;
    }
    let rel_parent = a
        .rel_path
        .rsplit_once('/')
        .map(|(p, _)| p.to_string())
        .unwrap_or_default();
    let new_rel = format!("{rel_parent}/{safe}");
    conn.execute(
        "UPDATE attachments SET filename = ?2, rel_path = ?3 WHERE id = ?1",
        params![id, safe, new_rel],
    )?;
    conn.execute(
        "UPDATE ideas SET cover_image = ?2 WHERE id = ?1 AND cover_image = ?3",
        params![a.idea_id, new_rel, a.rel_path],
    )?;
    rebuild_fts(conn, &a.idea_id)?;
    sync_idea_files(conn, vault, &a.idea_id)?;
    get_attachment(conn, vault, id)
}
