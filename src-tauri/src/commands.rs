use crate::attachments as att;
use crate::backup;
use crate::db;
use crate::error::{err, AppResult};
use crate::git;
use crate::github;
use crate::markdown;
use crate::models::*;
use crate::repo;
use crate::vault::{self, Vault};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

pub struct AppState {
    pub vault: Mutex<Vault>,
    pub db: Mutex<Connection>,
    pub settings: Mutex<Settings>,
}

impl AppState {
    pub fn open(path: PathBuf) -> AppResult<Self> {
        let vault = Vault::open(path)?;
        let conn = db::open(&vault.db_path())?;
        let settings = vault.read_settings();
        // Register attachments/assets for the asset protocol so <img> can load them.
        Ok(Self {
            vault: Mutex::new(vault),
            db: Mutex::new(conn),
            settings: Mutex::new(settings),
        })
    }

    fn conn(&self) -> std::sync::MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn vault(&self) -> std::sync::MutexGuard<'_, Vault> {
        self.vault.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn settings(&self) -> std::sync::MutexGuard<'_, Settings> {
        self.settings.lock().unwrap_or_else(|e| e.into_inner())
    }
}

// ---------------------------------------------------------------- config helpers

fn config_path() -> PathBuf {
    vault::config_dir().join("config.json")
}

pub fn read_config_vault() -> Option<PathBuf> {
    let raw = std::fs::read_to_string(config_path()).ok()?;
    let v: Value = serde_json::from_str(&raw).ok()?;
    v.get("vaultPath")
        .and_then(|p| p.as_str())
        .filter(|p| !p.trim().is_empty())
        .map(PathBuf::from)
}

fn write_config_vault(path: &std::path::Path) -> AppResult<()> {
    let dir = vault::config_dir();
    std::fs::create_dir_all(&dir)?;
    let body = json!({ "vaultPath": path.to_string_lossy() });
    std::fs::write(config_path(), serde_json::to_string_pretty(&body)?)?;
    Ok(())
}

pub fn initial_vault_path() -> PathBuf {
    if let Some(p) = read_config_vault() {
        if p.join("database").exists() || p.join(".ideavault").exists() || p.exists() {
            return p;
        }
    }
    vault::default_vault_path()
}

// ---------------------------------------------------------------- bootstrap

#[tauri::command]
pub fn bootstrap(app: AppHandle, state: State<'_, AppState>) -> AppResult<Bootstrap> {
    let vault = state.vault();
    let conn = state.conn();
    let settings = state.settings().clone();
    let _ = app.asset_protocol_scope().allow_directory(&vault.root, true);
    let _ = app.asset_protocol_scope().allow_directory(vault.ideas_dir(), true);

    // A schema migration may have invalidated the full-text index.
    if db::get_meta(&conn, "fts_dirty").as_deref() == Some("1") {
        let _ = repo::rebuild_all_files(&conn, &vault);
        let _ = db::set_meta(&conn, "fts_dirty", "0");
    }

    let db_size = std::fs::metadata(vault.db_path()).map(|m| m.len() as i64).unwrap_or(0);
    let ideas_size = db::dir_size(&vault.ideas_dir());
    let attachment_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM attachments", [], |r| r.get(0))
        .unwrap_or(0);
    let idea_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL", [], |r| r.get(0))
        .unwrap_or(0);

    Ok(Bootstrap {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        vault: VaultInfo {
            path: vault.root.to_string_lossy().to_string(),
            db_path: vault.db_path().to_string_lossy().to_string(),
            db_size,
            ideas_size,
            attachments_size: ideas_size,
            total_size: vault.size_bytes(),
            idea_count,
            attachment_count,
            schema_version: db::SCHEMA_VERSION,
        },
        folders: repo::list_folders(&conn),
        tags: repo::list_tags(&conn),
        counts: repo::counts(&conn),
        settings,
        github_authenticated: github::has_token(),
        git_available: git::available(),
        platform: std::env::consts::OS.to_string(),
    })
}

#[tauri::command]
pub fn counts(state: State<'_, AppState>) -> Counts {
    repo::counts(&state.conn())
}

#[tauri::command]
pub fn list_folders(state: State<'_, AppState>) -> Vec<Folder> {
    repo::list_folders(&state.conn())
}

#[tauri::command]
pub fn list_tags(state: State<'_, AppState>) -> Vec<Tag> {
    repo::list_tags(&state.conn())
}

#[tauri::command]
pub fn list_ideas(state: State<'_, AppState>, query: IdeaQuery) -> AppResult<IdeaList> {
    repo::list_ideas(&state.conn(), &query)
}

#[tauri::command]
pub fn get_idea(state: State<'_, AppState>, id: String) -> AppResult<Idea> {
    let vault = state.vault();
    let conn = state.conn();
    let mut idea = repo::get_idea(&conn, &id)?;
    for a in &mut idea.attachments {
        a.abs_path = vault
            .root
            .join(a.rel_path.replace('/', std::path::MAIN_SEPARATOR_STR))
            .to_string_lossy()
            .to_string();
    }
    Ok(idea)
}

#[tauri::command]
pub fn create_idea(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdeaInput,
) -> AppResult<Idea> {
    let vault = state.vault();
    let conn = state.conn();
    let idea = repo::create_idea(&conn, &vault, &input, false)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": idea.id }));
    Ok(idea)
}

#[tauri::command]
pub fn update_idea(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    input: IdeaInput,
) -> AppResult<Idea> {
    let vault = state.vault();
    let conn = state.conn();
    let idea = repo::update_idea(&conn, &vault, &id, &input)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": id }));
    Ok(idea)
}

#[tauri::command]
pub fn delete_idea(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    repo::delete_idea(&conn, &vault, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": id }));
    Ok(())
}

#[tauri::command]
pub fn restore_idea(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<Idea> {
    let vault = state.vault();
    let conn = state.conn();
    let idea = repo::restore_idea(&conn, &vault, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": id }));
    Ok(idea)
}

#[tauri::command]
pub fn purge_idea(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    repo::purge_idea(&conn, &vault, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": id }));
    Ok(())
}

#[tauri::command]
pub fn duplicate_idea(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<Idea> {
    let vault = state.vault();
    let conn = state.conn();
    let idea = repo::duplicate_idea(&conn, &vault, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "idea", "id": idea.id }));
    Ok(idea)
}

#[tauri::command]
pub fn move_ideas(
    app: AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
    folder_id: Option<String>,
) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    repo::move_ideas(&conn, &ids, folder_id)?;
    for id in &ids {
        repo::sync_idea_files(&conn, &vault, id)?;
    }
    let _ = app.emit("vault:changed", json!({ "kind": "move" }));
    Ok(())
}

// ---------------------------------------------------------------- folders

#[tauri::command]
pub fn create_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    parent_id: Option<String>,
    color: Option<String>,
) -> AppResult<Folder> {
    let conn = state.conn();
    let f = repo::create_folder(&conn, &name, parent_id, color)?;
    let _ = app.emit("vault:changed", json!({ "kind": "folder" }));
    Ok(f)
}

#[tauri::command]
pub fn update_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    name: Option<String>,
    parent_id: Option<String>,
    clear_parent: bool,
    color: Option<String>,
) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    repo::update_folder(&conn, &vault, &id, name, parent_id, clear_parent, color)?;
    let _ = app.emit("vault:changed", json!({ "kind": "folder" }));
    Ok(())
}

#[tauri::command]
pub fn delete_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    move_to: Option<String>,
) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    repo::delete_folder(&conn, &vault, &id, move_to)?;
    repo::rebuild_all_files(&conn, &vault)?;
    let _ = app.emit("vault:changed", json!({ "kind": "folder" }));
    Ok(())
}

// ---------------------------------------------------------------- tags

#[tauri::command]
pub fn rename_tag(app: AppHandle, state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    let conn = state.conn();
    repo::rename_tag(&conn, &id, &name)?;
    let _ = app.emit("vault:changed", json!({ "kind": "tag" }));
    Ok(())
}

#[tauri::command]
pub fn delete_tag(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    let conn = state.conn();
    repo::delete_tag(&conn, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "tag" }));
    Ok(())
}

#[tauri::command]
pub fn set_tag_color(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    color: Option<String>,
) -> AppResult<()> {
    let conn = state.conn();
    repo::set_tag_color(&conn, &id, color)?;
    let _ = app.emit("vault:changed", json!({ "kind": "tag" }));
    Ok(())
}

// ---------------------------------------------------------------- search + dashboard

#[tauri::command]
pub fn search(state: State<'_, AppState>, query: String, limit: Option<i64>) -> AppResult<IdeaList> {
    let conn = state.conn();
    if query.trim().is_empty() {
        return Ok(IdeaList { items: vec![], total: 0 });
    }
    let expr = db::fts_query(&query);
    let ids_with_rank: Vec<(String, f64)> = {
        let mut stmt = conn.prepare(
            "SELECT idea_id, bm25(ideas_fts, 10.0, 5.0, 1.0, 0.6, 3.0, 2.0, 2.0) AS rank
             FROM ideas_fts WHERE ideas_fts MATCH ?1 ORDER BY rank LIMIT ?2",
        )?;
        let rows = stmt.query_map(rusqlite::params![expr, limit.unwrap_or(60)], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))
        })?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let mut items = Vec::new();
    if ids_with_rank.is_empty() {
        return Ok(IdeaList { items, total: 0 });
    }
    let sql = format!(
        "SELECT {} FROM ideas i WHERE i.id = ?1 AND i.deleted_at IS NULL AND i.archived = 0",
        repo::SUMMARY_COLS
    );
    for (id, rank) in ids_with_rank {
        if let Ok(mut stmt) = conn.prepare(&sql) {
            if let Ok(mut summary) = stmt.query_row([&id], |r| repo::summary_from_row(&conn, r)) {
                summary.rank = Some(rank);
                items.push(summary);
            }
        }
    }
    Ok(IdeaList {
        total: items.len() as i64,
        items,
    })
}

#[tauri::command]
pub fn dashboard(state: State<'_, AppState>) -> AppResult<Dashboard> {
    let conn = state.conn();
    let recent = repo::list_ideas(
        &conn,
        &IdeaQuery {
            scope: Some("all".into()),
            sort: Some("updated".into()),
            desc: true,
            limit: Some(8),
            ..Default::default()
        },
    )?
    .items;
    let favorites = repo::list_ideas(
        &conn,
        &IdeaQuery {
            scope: Some("favorites".into()),
            sort: Some("updated".into()),
            desc: true,
            limit: Some(6),
            ..Default::default()
        },
    )?
    .items;
    let inbox = repo::list_ideas(
        &conn,
        &IdeaQuery {
            scope: Some("inbox".into()),
            sort: Some("updated".into()),
            desc: true,
            limit: Some(6),
            ..Default::default()
        },
    )?
    .items;
    let in_progress = repo::list_ideas(
        &conn,
        &IdeaQuery {
            scope: Some("all".into()),
            status: Some("in_progress".into()),
            limit: Some(6),
            ..Default::default()
        },
    )?
    .items;
    let counts = repo::counts(&conn);
    let folders = repo::list_folders(&conn);
    Ok(Dashboard {
        recent,
        favorites,
        inbox,
        in_progress,
        folders: folders.into_iter().filter(|f| f.parent_id.is_none()).take(8).collect(),
        total_ideas: counts.all,
        counts,
    })
}

// ---------------------------------------------------------------- settings

#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> Settings {
    state.settings().clone()
}

#[tauri::command]
pub fn settings_set(app: AppHandle, state: State<'_, AppState>, patch: Value) -> AppResult<Settings> {
    let vault = state.vault();
    let mut current = state.settings();
    let mut merged = serde_json::to_value(&*current)?;
    if let (Some(obj), Some(p)) = (merged.as_object_mut(), patch.as_object()) {
        for (k, v) in p {
            obj.insert(k.clone(), v.clone());
        }
    }
    let next: Settings = serde_json::from_value(merged)
        .map_err(|e| crate::error::AppError::Msg(format!("Invalid settings: {e}")))?;
    vault.write_settings(&next)?;
    *current = next.clone();
    let _ = app.emit("settings:changed", &next);
    Ok(next)
}

// ---------------------------------------------------------------- vault

#[tauri::command]
pub async fn vault_pick_directory(app: AppHandle) -> AppResult<Option<String>> {
    let picked = app
        .dialog()
        .file()
        .set_title("Choose a folder for your vault")
        .blocking_pick_folder();
    Ok(picked.map(|p| p.to_string()))
}

#[tauri::command]
pub fn vault_switch(app: AppHandle, state: State<'_, AppState>, path: String) -> AppResult<Bootstrap> {
    let target = PathBuf::from(&path);
    vault::validate_vault_root(&target)?;
    let vault = Vault::open(&target)?;
    let conn = db::open(&vault.db_path())?;
    // Re-ingest any Markdown that exists but is not in the database yet (moving a vault between PCs).
    let _ = ingest_markdown(&conn, &vault);
    write_config_vault(&vault.root)?;
    let settings = vault.read_settings();
    {
        let mut v = state.vault();
        *v = vault.clone();
        let mut d = state.conn();
        *d = conn;
        let mut s = state.settings();
        *s = settings;
    }
    let _ = app.asset_protocol_scope().allow_directory(&vault.root, true);
    let _ = app.emit("vault:changed", json!({ "kind": "switch" }));
    bootstrap(app, state)
}

#[tauri::command]
pub fn vault_info(state: State<'_, AppState>) -> AppResult<VaultInfo> {
    let vault = state.vault();
    let conn = state.conn();
    Ok(VaultInfo {
        path: vault.root.to_string_lossy().to_string(),
        db_path: vault.db_path().to_string_lossy().to_string(),
        db_size: std::fs::metadata(vault.db_path()).map(|m| m.len() as i64).unwrap_or(0),
        ideas_size: db::dir_size(&vault.ideas_dir()),
        attachments_size: db::dir_size(&vault.ideas_dir()),
        total_size: vault.size_bytes(),
        idea_count: conn
            .query_row("SELECT COUNT(*) FROM ideas WHERE deleted_at IS NULL", [], |r| r.get(0))
            .unwrap_or(0),
        attachment_count: conn
            .query_row("SELECT COUNT(*) FROM attachments", [], |r| r.get(0))
            .unwrap_or(0),
        schema_version: db::SCHEMA_VERSION,
    })
}

#[tauri::command]
pub fn open_path(app: AppHandle, path: String) -> AppResult<()> {
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))
}

#[tauri::command]
pub fn reveal_path(path: String) -> AppResult<()> {
    let p = PathBuf::from(&path);
    #[cfg(windows)]
    {
        let mut cmd = std::process::Command::new("explorer");
        if p.is_dir() {
            cmd.arg(&p);
        } else {
            cmd.arg(format!("/select,{}", p.to_string_lossy()));
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        cmd.spawn().map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = p;
        err("Reveal is only supported on Windows")
    }
}

#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> AppResult<()> {
    let allowed = url.starts_with("https://")
        || url.starts_with("http://")
        || url.starts_with("mailto:");
    if !allowed {
        return err("Only web and mail links can be opened");
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))
}

#[tauri::command]
pub fn copy_text(app: AppHandle, text: String) -> AppResult<()> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    app.clipboard()
        .write_text(text)
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> AppResult<()> {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    Ok(())
}

// ---------------------------------------------------------------- attachments

#[tauri::command]
pub async fn attachment_pick_and_add(
    app: AppHandle,
    state: State<'_, AppState>,
    idea_id: String,
) -> AppResult<Vec<Attachment>> {
    let picked = app
        .dialog()
        .file()
        .set_title("Attach files")
        .blocking_pick_files();
    let Some(files) = picked else {
        return Ok(vec![]);
    };
    let paths: Vec<PathBuf> = files.into_iter().filter_map(|f| f.into_path().ok()).collect();
    add_paths(&app, &state, &idea_id, &paths)
}

#[tauri::command]
pub fn attachment_add_paths(
    app: AppHandle,
    state: State<'_, AppState>,
    idea_id: String,
    paths: Vec<String>,
) -> AppResult<Vec<Attachment>> {
    let p: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    add_paths(&app, &state, &idea_id, &p)
}

fn add_paths(
    app: &AppHandle,
    state: &State<'_, AppState>,
    idea_id: &str,
    paths: &[PathBuf],
) -> AppResult<Vec<Attachment>> {
    let vault = state.vault();
    let conn = state.conn();
    let mut out = Vec::new();
    for p in paths {
        let a = att::add_attachment(&conn, &vault, idea_id, p, None)?;
        let mut a = a;
        a.abs_path = vault
            .root
            .join(a.rel_path.replace('/', std::path::MAIN_SEPARATOR_STR))
            .to_string_lossy()
            .to_string();
        out.push(a);
    }
    let _ = app.emit("vault:changed", json!({ "kind": "attachment", "id": idea_id }));
    Ok(out)
}

#[tauri::command]
pub fn attachment_remove(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    att::remove_attachment(&conn, &vault, &id)?;
    let _ = app.emit("vault:changed", json!({ "kind": "attachment" }));
    Ok(())
}

#[tauri::command]
pub fn attachment_rename(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> AppResult<Attachment> {
    let vault = state.vault();
    let conn = state.conn();
    let mut a = att::rename_attachment(&conn, &vault, &id, &name)?;
    a.abs_path = vault
        .root
        .join(a.rel_path.replace('/', std::path::MAIN_SEPARATOR_STR))
        .to_string_lossy()
        .to_string();
    let _ = app.emit("vault:changed", json!({ "kind": "attachment" }));
    Ok(a)
}

// ---------------------------------------------------------------- import / export / maintenance

fn ingest_markdown(conn: &Connection, vault: &Vault) -> AppResult<i64> {
    let root = vault.ideas_dir();
    if !root.exists() {
        return Ok(0);
    }
    let mut count = 0;
    let existing: Vec<String> = {
        let mut stmt = conn.prepare("SELECT file_rel FROM ideas WHERE file_rel != ''")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    for entry in walkdir::WalkDir::new(&root).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if !path.is_file() || path.extension().map(|e| e != "md").unwrap_or(true) {
            continue;
        }
        let rel = path
            .strip_prefix(&vault.root)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");
        if existing.contains(&rel) {
            continue;
        }
        let Ok(raw) = std::fs::read_to_string(path) else { continue };
        let parsed = markdown::parse_markdown(&raw);
        let Some(id) = parsed.id.clone().filter(|i| i.starts_with("idea_")) else {
            continue;
        };
        let exists: bool = conn
            .query_row("SELECT 1 FROM ideas WHERE id = ?1", [&id], |_| Ok(true))
            .unwrap_or(false);
        if exists {
            continue;
        }
        let folder_path = parsed.folder.clone().unwrap_or_default();
        let mut parent: Option<String> = None;
        for part in folder_path.split('/').filter(|p| !p.trim().is_empty()) {
            let existing_id: Option<String> = conn
                .query_row(
                    "SELECT id FROM folders WHERE name = ?1 AND parent_id IS ?2",
                    rusqlite::params![part, parent],
                    |r| r.get(0),
                )
                .ok();
            parent = Some(match existing_id {
                Some(f) => f,
                None => repo::create_folder(conn, part, parent.clone(), None)?.id,
            });
        }
        let ts = db::now_iso();
        let title = parsed
            .title
            .clone()
            .unwrap_or_else(|| "Imported idea".into());
        conn.execute(
            "INSERT INTO ideas(id, title, slug, description, content, folder_id, status, favorite,
                priority, kind, cover_image, created_at, updated_at, archived, deleted_at, is_sample, file_rel)
             VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,NULL,?11,?11,?12,NULL,0,?13)",
            rusqlite::params![
                id,
                title,
                db::slugify(&title),
                parsed.description.unwrap_or_default(),
                parsed.body,
                parent,
                if STATUSES.contains(&parsed.status.clone().unwrap_or_default().as_str()) {
                    parsed.status.unwrap_or_else(|| "inbox".into())
                } else {
                    "inbox".to_string()
                },
                parsed.favorite as i64,
                parsed.priority,
                parsed.kind,
                ts,
                parsed.archived as i64,
                rel
            ],
        )?;
        repo::set_idea_tags(conn, &id, &parsed.tags)?;
        repo::rebuild_fts(conn, &id)?;
        count += 1;
    }
    Ok(count)
}

#[tauri::command]
pub async fn import_markdown(app: AppHandle, state: State<'_, AppState>) -> AppResult<i64> {
    let picked = app
        .dialog()
        .file()
        .set_title("Import Markdown folder")
        .blocking_pick_folder();
    let Some(folder) = picked else { return Ok(0) };
    let root = folder
        .into_path()
        .map_err(|_| crate::error::AppError::Msg("Invalid folder".into()))?;
    let vault = state.vault();
    let conn = state.conn();
    let n = repo::import_markdown_dir(&conn, &vault, &root)?;
    let _ = app.emit("vault:changed", json!({ "kind": "import" }));
    Ok(n)
}

#[tauri::command]
pub async fn export_markdown(app: AppHandle, state: State<'_, AppState>) -> AppResult<Option<String>> {
    let picked = app
        .dialog()
        .file()
        .set_title("Export ideas as Markdown")
        .blocking_pick_folder();
    let Some(folder) = picked else { return Ok(None) };
    let target = folder
        .into_path()
        .map_err(|_| crate::error::AppError::Msg("Invalid folder".into()))?;
    let dest = target.join("IdeaVault-Markdown-Export");
    let vault = state.vault();
    repo::rebuild_all_files(&state.conn(), &vault)?;
    let n = repo::export_markdown_bundle(&vault, &dest)?;
    Ok(Some(format!("{n} files exported to {}", dest.display())))
}

#[tauri::command]
pub fn rebuild_index(state: State<'_, AppState>) -> AppResult<i64> {
    let vault = state.vault();
    let conn = state.conn();
    conn.execute("DELETE FROM ideas_fts", [])?;
    repo::rebuild_all_files(&conn, &vault)
}

// ---------------------------------------------------------------- backups

#[tauri::command]
pub fn backup_create(state: State<'_, AppState>, label: Option<String>) -> AppResult<BackupEntry> {
    let vault = state.vault();
    let entry = backup::create_backup(&vault, label.as_deref().unwrap_or(""))?;
    let mut s = state.settings();
    s.last_backup_at = db::now_iso();
    let _ = vault.write_settings(&s);
    Ok(entry)
}

#[tauri::command]
pub fn backup_list(state: State<'_, AppState>) -> Vec<BackupEntry> {
    backup::list_backups(&state.vault())
}

#[tauri::command]
pub fn backup_restore(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> AppResult<()> {
    let vault = state.vault();
    let target = PathBuf::from(&path);
    backup::restore_backup(&vault, &target)?;
    let conn = db::open(&vault.db_path())?;
    {
        let mut d = state.conn();
        *d = conn;
    }
    let _ = app.emit("vault:changed", json!({ "kind": "restore" }));
    Ok(())
}

#[tauri::command]
pub async fn backup_choose_file(app: AppHandle) -> AppResult<Option<String>> {
    let picked = app
        .dialog()
        .file()
        .set_title("Select a backup to restore")
        .add_filter("IdeaVault backup", &["zip"])
        .blocking_pick_file();
    Ok(picked.map(|p| p.to_string()))
}

#[tauri::command]
pub async fn vault_export_zip(app: AppHandle, state: State<'_, AppState>) -> AppResult<Option<String>> {
    let default_name = format!(
        "IdeaVault-export-{}.zip",
        chrono::Local::now().format("%Y%m%d")
    );
    let picked = app
        .dialog()
        .file()
        .set_title("Export vault")
        .set_file_name(&default_name)
        .add_filter("Zip archive", &["zip"])
        .blocking_save_file();
    let Some(target) = picked else { return Ok(None) };
    let path = target
        .into_path()
        .map_err(|_| crate::error::AppError::Msg("Invalid path".into()))?;
    let vault = state.vault();
    let entry = backup::export_vault(&vault, &path)?;
    Ok(Some(entry.path))
}

// ---------------------------------------------------------------- git

#[tauri::command]
pub fn git_status(state: State<'_, AppState>) -> GitStatus {
    git::status(&state.vault().root)
}

#[tauri::command]
pub fn git_init(app: AppHandle, state: State<'_, AppState>) -> AppResult<GitStatus> {
    let vault = state.vault();
    let st = git::init(&vault.root)?;
    let _ = app.emit("git:changed", &st);
    Ok(st)
}

fn token() -> Option<String> {
    github::get_token()
}

#[tauri::command]
pub fn git_commit(app: AppHandle, state: State<'_, AppState>, message: String) -> AppResult<GitStatus> {
    let vault = state.vault();
    // Make sure the on-disk Markdown mirrors the database before committing.
    repo::rebuild_all_files(&state.conn(), &vault)?;
    let msg = if message.trim().is_empty() {
        format!("IdeaVault update · {}", chrono::Local::now().format("%Y-%m-%d %H:%M"))
    } else {
        message
    };
    git::commit(&vault.root, &msg)?;
    let st = git::status(&vault.root);
    let _ = app.emit("git:changed", &st);
    Ok(st)
}

#[tauri::command]
pub fn git_push(app: AppHandle, state: State<'_, AppState>, branch: Option<String>) -> AppResult<SyncResult> {
    let vault = state.vault();
    let settings = state.settings().clone();
    let branch_name = branch.unwrap_or(settings.github_branch);
    git::push(&vault.root, &branch_name, token().as_deref())?;
    let st = git::status(&vault.root);
    let _ = app.emit("git:changed", &st);
    Ok(SyncResult {
        ok: true,
        message: "Pushed your vault to GitHub.".into(),
        status: st,
    })
}

#[tauri::command]
pub fn git_pull(app: AppHandle, state: State<'_, AppState>, branch: Option<String>) -> AppResult<SyncResult> {
    let vault = state.vault();
    let settings = state.settings().clone();
    let branch_name = branch.unwrap_or(settings.github_branch);
    git::pull(&vault.root, &branch_name, token().as_deref())?;
    // Remote Markdown may add new ideas.
    {
        let conn = state.conn();
        let _ = ingest_markdown(&conn, &vault);
    }
    let st = git::status(&vault.root);
    let _ = app.emit("git:changed", &st);
    Ok(SyncResult {
        ok: true,
        message: "Pulled the latest changes from GitHub.".into(),
        status: st,
    })
}

#[tauri::command]
pub fn git_sync(
    app: AppHandle,
    state: State<'_, AppState>,
    message: Option<String>,
    branch: Option<String>,
) -> AppResult<SyncResult> {
    let vault = state.vault();
    let settings = state.settings().clone();
    let branch_name = branch.unwrap_or(settings.github_branch.clone());
    repo::rebuild_all_files(&state.conn(), &vault)?;
    let st0 = git::status(&vault.root);
    if st0.has_conflicts {
        return err("There are unresolved merge conflicts in the repository. Resolve them in Git first.");
    }
    let provided = message.unwrap_or_default();
    let msg = if provided.trim().is_empty() {
        format!("IdeaVault sync · {}", chrono::Local::now().format("%Y-%m-%d %H:%M"))
    } else {
        provided
    };
    if !st0.clean {
        git::commit(&vault.root, &msg)?;
    }
    if !st0.remote.is_empty() {
        if st0.behind > 0 {
            git::pull(&vault.root, &branch_name, token().as_deref())?;
        }
        git::push(&vault.root, &branch_name, token().as_deref())?;
    }
    {
        let mut s = state.settings();
        s.github_last_sync = db::now_iso();
        let _ = vault.write_settings(&s);
    }
    let st = git::status(&vault.root);
    let _ = app.emit("git:changed", &st);
    Ok(SyncResult {
        ok: true,
        message: if st0.remote.is_empty() {
            "Committed locally. Connect a GitHub repository to back it up.".into()
        } else {
            "Your vault is in sync with GitHub.".into()
        },
        status: st,
    })
}

#[tauri::command]
pub fn git_history(state: State<'_, AppState>) -> Vec<CommitEntry> {
    git::log(&state.vault().root, 30)
}

#[tauri::command]
pub fn git_set_remote(state: State<'_, AppState>, url: String) -> AppResult<GitStatus> {
    let vault = state.vault();
    git::set_remote(&vault.root, &url)?;
    Ok(git::status(&vault.root))
}

// ---------------------------------------------------------------- github

#[tauri::command]
pub async fn github_sign_in(app: AppHandle, state: State<'_, AppState>, token: String) -> AppResult<GithubAccount> {
    if token.trim().is_empty() {
        return err("Paste a personal access token to continue");
    }
    let account = github::validate(token.trim())?;
    github::save_token(token.trim())?;
    {
        let mut s = state.settings();
        s.github_connected = true;
        let vault = state.vault();
        let _ = vault.write_settings(&s);
    }
    let _ = app.emit("github:changed", &account);
    Ok(account)
}

#[tauri::command]
pub fn github_account_cached(state: State<'_, AppState>) -> AppResult<Option<GithubAccount>> {
    let _ = state;
    match github::get_token() {
        Some(t) => github::account(&t).map(Some),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn github_repos() -> AppResult<Vec<GithubRepo>> {
    match github::get_token() {
        Some(t) => github::list_repos(&t),
        None => err("Not signed in to GitHub"),
    }
}

#[tauri::command]
pub fn github_create_repo(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    private: bool,
    description: Option<String>,
) -> AppResult<GithubRepo> {
    let token = github::get_token().ok_or_else(|| crate::error::AppError::Msg("Not signed in to GitHub".into()))?;
    let repo = github::create_repo(&token, &name, private, description.as_deref().unwrap_or(""))?;
    {
        let mut s = state.settings();
        s.github_owner = repo
            .full_name
            .split('/')
            .next()
            .unwrap_or_default()
            .to_string();
        s.github_repo = repo.name.clone();
        s.github_branch = repo.default_branch.clone();
        let vault = state.vault();
        let _ = vault.write_settings(&s);
    }
    let _ = app.emit("github:changed", &repo);
    Ok(repo)
}

#[tauri::command]
pub fn github_connect_repo(
    app: AppHandle,
    state: State<'_, AppState>,
    full_name: String,
    branch: Option<String>,
    mode: Option<String>,
) -> AppResult<GitStatus> {
    // mode: "push" (use this vault) | "clone" (replace local contents from the repo)
    let token = github::get_token().ok_or_else(|| crate::error::AppError::Msg("Not signed in to GitHub".into()))?;
    let (owner, name) = full_name
        .split_once('/')
        .ok_or_else(|| crate::error::AppError::Msg("Invalid repository".into()))?;
    let info = github::repo_info(&token, owner, name)?;
    let vault = state.vault();
    let vault_path = vault.root.clone();
    let branch_name = branch.unwrap_or_else(|| info.default_branch.clone());

    if mode.as_deref() == Some("clone") {
        let tmp = vault::config_dir().join("clone-temp");
        let _ = std::fs::remove_dir_all(&tmp);
        git::clone_repo(&info.clone_url, &tmp, Some(&token))?;
        // Move ideas over without deleting anything the user already has.
        let ideas_src = tmp.join("Ideas");
        if ideas_src.exists() {
            for entry in walkdir::WalkDir::new(&ideas_src).into_iter().filter_map(|e| e.ok()) {
                if entry.file_type().is_file() {
                    let rel = entry.path().strip_prefix(&ideas_src).unwrap_or(entry.path());
                    let dest = vault.ideas_dir().join(rel);
                    if let Some(p) = dest.parent() {
                        std::fs::create_dir_all(p)?;
                    }
                    if !dest.exists() {
                        std::fs::copy(entry.path(), &dest)?;
                    }
                }
            }
        }
        let _ = std::fs::remove_dir_all(&tmp);
    }

    if !git::is_repo(&vault_path) {
        git::init(&vault_path)?;
    }
    git::set_remote(&vault_path, &info.clone_url)?;
    {
        let mut s = state.settings();
        s.github_owner = owner.to_string();
        s.github_repo = name.to_string();
        s.github_branch = branch_name;
        s.github_connected = true;
        let _ = vault.write_settings(&s);
    }
    let conn = state.conn();
    let _ = ingest_markdown(&conn, &vault);
    let st = git::status(&vault_path);
    let _ = app.emit("git:changed", &st);
    Ok(st)
}

#[tauri::command]
pub fn github_disconnect(app: AppHandle, state: State<'_, AppState>, forget_token: bool) -> AppResult<()> {
    if forget_token {
        github::clear_token()?;
    }
    {
        let mut s = state.settings();
        s.github_connected = false;
        s.github_repo.clear();
        s.github_owner.clear();
        let vault = state.vault();
        let _ = vault.write_settings(&s);
    }
    let _ = app.emit("github:changed", Value::Null);
    Ok(())
}

#[tauri::command]
pub async fn github_pick_token_help(app: AppHandle) -> AppResult<()> {
    app.opener()
        .open_url(
            "https://github.com/settings/tokens/new?scopes=repo&description=IdeaVault%20backup",
            None::<&str>,
        )
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))
}

#[tauri::command]
pub fn github_open_repo(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let s = state.settings().clone();
    if s.github_owner.is_empty() || s.github_repo.is_empty() {
        return err("No repository connected");
    }
    app.opener()
        .open_url(
            format!("https://github.com/{}/{}", s.github_owner, s.github_repo),
            None::<&str>,
        )
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))
}

// ---------------------------------------------------------------- sample data

#[tauri::command]
pub fn seed_samples(app: AppHandle, state: State<'_, AppState>) -> AppResult<i64> {
    let vault = state.vault();
    let conn = state.conn();
    let n = crate::samples::install(&conn, &vault)?;
    let _ = crate::tasks::seed_for_ideas(&conn, &vault);
    let _ = app.emit("vault:changed", json!({ "kind": "sample" }));
    let _ = app.emit("tasks:changed", json!({ "kind": "seed" }));
    Ok(n)
}

#[tauri::command]
pub fn clear_samples(app: AppHandle, state: State<'_, AppState>) -> AppResult<i64> {
    let vault = state.vault();
    let conn = state.conn();
    let n = repo::clear_samples(&conn, &vault)?;
    let _ = app.emit("vault:changed", json!({ "kind": "sample" }));
    Ok(n)
}

// ---------------------------------------------------------------- quick capture window

#[tauri::command]
pub fn hide_capture_window(app: AppHandle) -> AppResult<()> {
    if let Some(w) = app.get_webview_window("capture") {
        let _ = w.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn open_capture_window(app: AppHandle) -> AppResult<()> {
    crate::show_capture(&app);
    Ok(())
}

// ---------------------------------------------------------------- tasks

#[tauri::command]
pub fn task_board(state: State<'_, AppState>, query: TaskQuery) -> AppResult<TaskBoard> {
    crate::tasks::board(&state.conn(), &query)
}

#[tauri::command]
pub fn task_counts(state: State<'_, AppState>) -> TaskCounts {
    crate::tasks::counts(&state.conn())
}

#[tauri::command]
pub fn task_get(state: State<'_, AppState>, id: String) -> AppResult<Task> {
    crate::tasks::get_task(&state.conn(), &id)
}

#[tauri::command]
pub fn task_create(
    app: AppHandle,
    state: State<'_, AppState>,
    input: TaskInput,
) -> AppResult<Task> {
    let vault = state.vault();
    let conn = state.conn();
    let task = crate::tasks::create_task(&conn, &vault, &input)?;
    let _ = app.emit("tasks:changed", json!({ "kind": "create", "id": task.id }));
    Ok(task)
}

#[tauri::command]
pub fn task_update(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    input: TaskInput,
) -> AppResult<Task> {
    let vault = state.vault();
    let conn = state.conn();
    let task = crate::tasks::update_task(&conn, &vault, &id, &input)?;
    let _ = app.emit("tasks:changed", json!({ "kind": "update", "id": id }));
    Ok(task)
}

#[tauri::command]
pub fn task_delete(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    let vault = state.vault();
    let conn = state.conn();
    crate::tasks::delete_task(&conn, &vault, &id)?;
    let _ = app.emit("tasks:changed", json!({ "kind": "delete", "id": id }));
    Ok(())
}

#[tauri::command]
pub fn task_move(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    status: String,
    sort_order: Option<i64>,
) -> AppResult<Task> {
    let vault = state.vault();
    let conn = state.conn();
    let task = crate::tasks::move_task(&conn, &vault, &id, &status, sort_order.unwrap_or(0))?;
    let _ = app.emit("tasks:changed", json!({ "kind": "move", "id": id }));
    Ok(task)
}

#[tauri::command]
pub fn task_seed_demo(app: AppHandle, state: State<'_, AppState>) -> AppResult<i64> {
    let vault = state.vault();
    let conn = state.conn();
    let n = crate::tasks::seed_for_ideas(&conn, &vault)?;
    let _ = app.emit("tasks:changed", json!({ "kind": "seed" }));
    Ok(n)
}

#[tauri::command]
pub fn task_archive(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    archived: bool,
) -> AppResult<Task> {
    let vault = state.vault();
    let conn = state.conn();
    let task = crate::tasks::archive_task(&conn, &vault, &id, archived)?;
    let _ = app.emit("tasks:changed", json!({ "kind": "archive", "id": id }));
    Ok(task)
}

// ---------------------------------------------------------------- reports

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportRequest {
    pub format: String,
    pub language: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default)]
    pub folder_id: Option<String>,
    #[serde(default)]
    pub tag_id: Option<String>,
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub date_from: Option<String>,
    #[serde(default)]
    pub date_to: Option<String>,
    #[serde(default = "default_true")]
    pub include_content: bool,
    /// When set, skip the save dialog and write here (used by automated exports).
    #[serde(default)]
    pub path: Option<String>,
}

fn default_true() -> bool {
    true
}

#[tauri::command]
pub async fn report_export(
    app: AppHandle,
    state: State<'_, AppState>,
    request: ReportRequest,
) -> AppResult<Option<String>> {
    let format = crate::export::ExportFormat::parse(&request.format)?;
    let language = match request.language.as_str() {
        "fa" | "ar" | "en" => request.language.clone(),
        _ => "en".to_string(),
    };

    let (ideas, default_name) = {
        let conn = state.conn();
        let query = IdeaQuery {
            scope: Some(request.scope.clone().unwrap_or_else(|| "all".into())),
            folder_id: request.folder_id.clone(),
            include_descendants: true,
            tag_id: request.tag_id.clone(),
            status: request.status.clone(),
            search: request.search.clone(),
            sort: Some("updated".into()),
            desc: true,
            limit: Some(5000),
            date_from: request.date_from.clone(),
            date_to: request.date_to.clone(),
            ..Default::default()
        };
        let list = repo::list_ideas(&conn, &query)?;
        let mut ideas = Vec::new();
        for summary in list.items {
            if let Ok(idea) = repo::get_idea(&conn, &summary.id) {
                ideas.push(idea);
            }
        }
        let stamp = chrono::Local::now().format("%Y%m%d-%H%M");
        let name = format!("IdeaVault-report-{stamp}");
        (ideas, name)
    };

    if ideas.is_empty() {
        return err("There are no ideas matching this report.");
    }

    let ext = if format == crate::export::ExportFormat::Pdf { "pdf" } else { "xlsx" };
    let path = match request.path.clone().filter(|p| !p.trim().is_empty()) {
        Some(p) => std::path::PathBuf::from(p),
        None => {
            let picked = app
                .dialog()
                .file()
                .set_title("Save report")
                .set_file_name(&format!("{default_name}.{ext}"))
                .add_filter(if ext == "pdf" { "PDF document" } else { "Excel workbook" }, &[ext])
                .blocking_save_file();
            let Some(target) = picked else { return Ok(None) };
            target
                .into_path()
                .map_err(|_| crate::error::AppError::Msg("Invalid path".into()))?
        }
    };

    let title = if request.title.trim().is_empty() {
        "IdeaVault".to_string()
    } else {
        request.title.clone()
    };

    match format {
        crate::export::ExportFormat::Pdf => {
            let html = crate::export::build_html(&crate::export::PdfOptions {
                language: &language,
                title: &title,
                ideas: &ideas,
                include_content: request.include_content,
                include_attachments: true,
            });
            crate::export::html_to_pdf(&html, &path)?;
        }
        crate::export::ExportFormat::Excel => {
            crate::export::write_xlsx(&ideas, &language, &path)?;
        }
    }

    let _ = app.emit("report:done", json!({ "path": path.to_string_lossy() }));
    Ok(Some(path.to_string_lossy().to_string()))
}
