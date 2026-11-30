use crate::error::{err, AppError, AppResult};
use crate::models::Settings;
use std::path::{Component, Path, PathBuf};

pub const APP_DIR_NAME: &str = "IdeaVault";

#[derive(Debug, Clone)]
pub struct Vault {
    pub root: PathBuf,
}

/// Directory holding app-level config (outside the vault).
pub fn config_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(APP_DIR_NAME)
}

/// Default vault location when the user has none yet.
pub fn default_vault_path() -> PathBuf {
    if let Some(docs) = dirs::document_dir() {
        docs.join(APP_DIR_NAME)
    } else {
        config_dir().join("Vault")
    }
}

impl Vault {
    pub fn open(root: impl Into<PathBuf>) -> AppResult<Self> {
        let root = root.into();
        if root.exists() && !root.is_dir() {
            return err(format!("Vault path is not a folder: {}", root.display()));
        }
        std::fs::create_dir_all(&root)?;
        let v = Vault { root };
        v.ensure_layout()?;
        Ok(v)
    }

    pub fn ensure_layout(&self) -> AppResult<()> {
        for d in ["database", "Ideas", "backups", "settings", "cache", ".ideavault"] {
            std::fs::create_dir_all(self.root.join(d))?;
        }
        let readme = self.root.join("README.md");
        if !readme.exists() {
            std::fs::write(&readme, VAULT_README)?;
        }
        let gi = self.root.join(".gitignore");
        if !gi.exists() {
            std::fs::write(&gi, GITIGNORE)?;
        }
        let manifest = self.root.join("manifest.json");
        if !manifest.exists() {
            let body = serde_json::json!({
                "format": "ideavault-vault",
                "version": 1,
                "createdWith": format!("IdeaVault {}", env!("CARGO_PKG_VERSION")),
                "description": "Portable IdeaVault repository. Ideas live in Ideas/**/*.md as Markdown with YAML frontmatter."
            });
            std::fs::write(&manifest, serde_json::to_string_pretty(&body)?)?;
        }
        Ok(())
    }

    pub fn db_path(&self) -> PathBuf {
        self.root.join("database").join("ideavault.db")
    }
    pub fn ideas_dir(&self) -> PathBuf {
        self.root.join("Ideas")
    }
    pub fn backups_dir(&self) -> PathBuf {
        self.root.join("backups")
    }
    pub fn settings_path(&self) -> PathBuf {
        self.root.join("settings").join("settings.json")
    }

    /// Join a user-supplied relative path safely (no traversal, no absolute paths).
    pub fn resolve(&self, rel: &str) -> AppResult<PathBuf> {
        let rel_path = Path::new(rel);
        for c in rel_path.components() {
            match c {
                Component::Normal(_) => {}
                _ => return err("Invalid path"),
            }
        }
        let joined = self.root.join(rel_path);
        let canon_root = self.root.canonicalize().unwrap_or_else(|_| self.root.clone());
        let canon_parent = joined
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| canon_root.clone());
        if let Ok(canon) = canon_parent.canonicalize() {
            if !canon.starts_with(&canon_root) {
                return err("Path escapes the vault");
            }
        }
        Ok(joined)
    }

    pub fn read_settings(&self) -> Settings {
        let mut s = Settings::default();
        s.vault_path = self.root.to_string_lossy().to_string();
        if let Ok(raw) = std::fs::read_to_string(self.settings_path()) {
            if let Ok(file) = serde_json::from_str::<Settings>(&raw) {
                let vault_path = s.vault_path.clone();
                s = file;
                s.vault_path = vault_path;
            }
        }
        s
    }

    pub fn write_settings(&self, settings: &Settings) -> AppResult<()> {
        let mut s = settings.clone();
        s.vault_path = self.root.to_string_lossy().to_string();
        let raw = serde_json::to_string_pretty(&s)?;
        let tmp = self.settings_path().with_extension("json.tmp");
        std::fs::write(&tmp, raw)?;
        std::fs::rename(&tmp, self.settings_path())?;
        Ok(())
    }

    pub fn size_bytes(&self) -> i64 {
        crate::db::dir_size(&self.root)
    }
}

pub fn validate_vault_root(path: &Path) -> AppResult<()> {
    let s = path.to_string_lossy();
    if s.trim().is_empty() {
        return Err(AppError::Msg("Vault path is empty".into()));
    }
    let forbidden = [r"C:\Windows", r"C:\Program Files", r"C:\Program Files (x86)"];
    for f in forbidden {
        if s.eq_ignore_ascii_case(f) || s.starts_with(&format!("{}\\", f)) {
            return err("This location is not suitable for a vault");
        }
    }
    Ok(())
}

pub const GITIGNORE: &str = r#"# IdeaVault — files that must not be committed
database/
cache/
settings/
backups/
.ideavault/lock
*.tmp
*.db-wal
*.db-shm
Thumbs.db
desktop.ini
.DS_Store
~$*
"#;

pub const VAULT_README: &str = r#"# IdeaVault Repository

This folder is an **IdeaVault** vault: a portable, local-first idea library that is also a
plain Git repository.

## Layout

```
Ideas/                Each idea is a Markdown file with YAML frontmatter
  <Folder>/<Sub>/idea-slug.md
  <Folder>/<Sub>/assets/<idea-slug>/<attachment files>
backups/              Local backups (not committed)
database/             SQLite index — rebuilt from the Markdown files if lost (not committed)
settings/             App settings (not committed)
manifest.json         Vault format description
```

## The idea file

Every idea is a single `.md` file. Its YAML frontmatter holds the metadata, and the body is
your Markdown content:

```markdown
---
id: "idea_1a2b3c"
title: "My idea"
created: "2026-01-01T10:00:00.000Z"
updated: "2026-01-01T10:05:00.000Z"
status: "exploring"
tags:
  - "AI"
folder: "AI/Agents"
favorite: false
---

Your content in Markdown.
```

Because ideas are plain Markdown, you can read, search, edit, or migrate them with any tool.
Attachments are copied next to the idea and referenced relatively, so the vault stays valid
after being moved or cloned on another computer.

## Sync

Use **Settings → GitHub** inside IdeaVault to connect this folder to a private repository.
Commits and pushes are always explicit — IdeaVault never uploads your ideas on its own.
"#;
