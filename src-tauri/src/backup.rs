use crate::db::now_iso;
use crate::error::{err, AppResult};
use crate::models::BackupEntry;
use crate::vault::Vault;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

fn stamp() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S").to_string()
}

fn is_skipped(rel: &str) -> bool {
    rel.starts_with("backups") || rel.starts_with("cache") || rel.ends_with("-wal") || rel.ends_with("-shm")
}

fn add_dir(zip: &mut zip::ZipWriter<std::fs::File>, root: &Path, base: &Path, prefix: &str) -> AppResult<u32> {
    let mut count = 0;
    for entry in walkdir::WalkDir::new(root).into_iter().filter_map(|e| e.ok()) {
        if !entry.file_type().is_file() {
            continue;
        }
        let rel = entry.path().strip_prefix(base).unwrap_or(entry.path());
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if is_skipped(&rel_str) {
            continue;
        }
        if rel_str.ends_with(".md.tmp") {
            continue;
        }
        let name = if prefix.is_empty() {
            rel_str.clone()
        } else {
            format!("{prefix}/{rel_str}")
        };
        let options: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        zip.start_file(name, options)
            .map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
        let mut f = std::fs::File::open(entry.path())?;
        let mut buf = Vec::new();
        f.read_to_end(&mut buf)?;
        zip.write_all(&buf)?;
        count += 1;
    }
    Ok(count)
}

/// Create a backup zip of the current vault. Never overwrites an existing file.
pub fn create_backup(vault: &Vault, label: &str) -> AppResult<BackupEntry> {
    std::fs::create_dir_all(vault.backups_dir())?;
    let clean: String = label
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    let base = if clean.trim_matches('-').is_empty() {
        format!("ideavault-backup-{}", stamp())
    } else {
        format!("{}-{}", clean.trim_matches('-'), stamp())
    };
    let mut name = format!("{base}.zip");
    let mut n = 1;
    while vault.backups_dir().join(&name).exists() {
        name = format!("{base}-{n}.zip");
        n += 1;
    }
    let path = vault.backups_dir().join(&name);
    let file = std::fs::File::create(&path)?;
    let mut zip = zip::ZipWriter::new(file);
    add_dir(&mut zip, &vault.root, &vault.root, "")?;
    zip.finish().map_err(|e| crate::error::AppError::Msg(e.to_string()))?;

    Ok(BackupEntry {
        name,
        path: path.to_string_lossy().to_string(),
        size: std::fs::metadata(&path).map(|m| m.len() as i64).unwrap_or(0),
        created_at: now_iso(),
    })
}

pub fn list_backups(vault: &Vault) -> Vec<BackupEntry> {
    let mut out = Vec::new();
    if let Ok(entries) = std::fs::read_dir(vault.backups_dir()) {
        for e in entries.filter_map(|e| e.ok()) {
            let path = e.path();
            if path.extension().map(|x| x == "zip").unwrap_or(false) {
                let meta = e.metadata().ok();
                let created = meta
                    .as_ref()
                    .and_then(|m| m.modified().ok())
                    .map(|t| {
                        let dt: chrono::DateTime<chrono::Local> = t.into();
                        dt.to_rfc3339()
                    })
                    .unwrap_or_default();
                out.push(BackupEntry {
                    name: e.file_name().to_string_lossy().to_string(),
                    path: path.to_string_lossy().to_string(),
                    size: meta.map(|m| m.len() as i64).unwrap_or(0),
                    created_at: created,
                });
            }
        }
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    out
}

/// Restore a backup into the vault. The current state is preserved in `backups/pre-restore-*`.
pub fn restore_backup(vault: &Vault, backup_path: &Path) -> AppResult<()> {
    if !backup_path.exists() {
        return err("Backup file not found");
    }
    let work = vault.backups_dir().join(format!("pre-restore-{}", stamp()));
    std::fs::create_dir_all(&work)?;

    let file = std::fs::File::open(backup_path)?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| crate::error::AppError::Msg(e.to_string()))?;

    // Keep the current vault contents aside first — nothing is ever deleted.
    for dir in ["Ideas", "database", "settings"] {
        let src = vault.root.join(dir);
        if src.exists() {
            copy_dir(&src, &work.join(dir))?;
        }
    }

    let staging = vault.backups_dir().join(format!(".restore-{}", stamp()));
    std::fs::create_dir_all(&staging)?;
    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
        let rel = match entry.enclosed_name() {
            Some(p) => p.to_path_buf(),
            None => continue,
        };
        if rel.components().any(|c| matches!(c, std::path::Component::ParentDir)) {
            continue;
        }
        let dest = staging.join(&rel);
        if entry.is_dir() {
            std::fs::create_dir_all(&dest)?;
            continue;
        }
        if let Some(p) = dest.parent() {
            std::fs::create_dir_all(p)?;
        }
        let mut out = std::fs::File::create(&dest)?;
        std::io::copy(&mut entry, &mut out)?;
    }

    for dir in ["Ideas", "database", "settings"] {
        let from = staging.join(dir);
        if from.exists() {
            let to = vault.root.join(dir);
            if to.exists() {
                std::fs::remove_dir_all(&to)?;
            }
            copy_dir(&from, &to)?;
        }
    }
    let _ = std::fs::remove_dir_all(&staging);
    Ok(())
}

pub fn export_vault(vault: &Vault, target: &Path) -> AppResult<BackupEntry> {
    let file = std::fs::File::create(target)?;
    let mut zip = zip::ZipWriter::new(file);
    add_dir(&mut zip, &vault.root, &vault.root, "")?;
    zip.finish().map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
    Ok(BackupEntry {
        name: target
            .file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_default(),
        path: target.to_string_lossy().to_string(),
        size: std::fs::metadata(target).map(|m| m.len() as i64).unwrap_or(0),
        created_at: now_iso(),
    })
}

pub fn copy_dir(from: &Path, to: &Path) -> AppResult<()> {
    std::fs::create_dir_all(to)?;
    for entry in walkdir::WalkDir::new(from).into_iter().filter_map(|e| e.ok()) {
        let rel = entry.path().strip_prefix(from).unwrap_or(entry.path());
        let dest = to.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&dest)?;
        } else {
            if let Some(p) = dest.parent() {
                std::fs::create_dir_all(p)?;
            }
            std::fs::copy(entry.path(), &dest)?;
        }
    }
    Ok(())
}

pub fn pick_export_path(vault: &Vault) -> PathBuf {
    vault
        .backups_dir()
        .join(format!("ideavault-export-{}.zip", stamp()))
}
