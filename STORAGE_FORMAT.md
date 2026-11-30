# Storage format

IdeaVault is designed so your ideas outlive the application. Everything important is a plain file in
a folder you choose.

## Vault layout

```
<vault>/
├── Ideas/                     one Markdown file per idea
│   ├── <Folder>/              the folder tree you create in the app
│   │   ├── <idea-slug>.md
│   │   └── assets/
│   │       └── <idea-slug>/
│   │           ├── screenshot.png
│   │           └── spec.pdf
│   └── <TopLevelIdea>.md
├── database/
│   └── ideavault.db           SQLite index + FTS5 (rebuildable)
├── backups/
│   ├── ideavault-backup-20260101-120000.zip
│   └── pre-restore-20260101-130000/    previous state before a restore
├── Tasks/
│   └── tasks.json             task board mirror (workflow, archive flag, links)
├── settings/
│   └── settings.json
├── cache/                     scratch space (safe to delete)
├── .ideavault/                vault marker
├── manifest.json              format + version descriptor
├── README.md                  vault README (committed to Git)
├── .gitignore                 excludes database/, settings/, backups/, cache/
```

The vault can live anywhere: `Documents\IdeaVault` by default, or any folder (including another
drive). Point IdeaVault at it with **Settings → Storage → Change location**.

## Idea file format

YAML frontmatter, then the Markdown body. Example:

```markdown
---
id: "idea_9f1c0d3a5e7b4c2d8a6f1e0b3c4d5e6f"
title: "دستیار هوشمند مدیریت فایل"
description: "An agent that organises downloads and answers questions about them."
created: "2026-11-25T09:12:41.204Z"
updated: "2026-11-25T10:03:07.991Z"
status: "exploring"
priority: "medium"
kind: "product"
tags:
  - "AI"
  - "Automation"
folder: "AI/AI Agents"
favorite: true
archived: false
cover: "Ideas/AI/AI Agents/assets/personal-agent/sketch.png"
attachments:
  - path: "Ideas/AI/AI Agents/assets/personal-agent/spec.pdf"
    name: "spec.pdf"
    size: 284417
    sha256: "9b7f…"
generator: IdeaVault
---

## The problem

…
```

| Field | Meaning |
| --- | --- |
| `id` | Stable identifier (`idea_` + UUID). Used for internal links and duplicate detection. |
| `title` | Display title. Filenames derive from a slug of the title. |
| `description` | One-line summary shown on cards. Optional. |
| `created` / `updated` | ISO 8601 UTC timestamps. |
| `status` | `inbox`, `exploring`, `planned`, `in_progress`, `on_hold`, `completed`. |
| `tags` | List of tag names; colours live in the database only. |
| `folder` | Human-readable folder path, e.g. `AI/AI Agents`. Used when importing elsewhere. |
| `favorite`, `archived` | Booleans. |
| `cover` | Vault-relative path to the cover image. |
| `attachments` | Vault-relative paths + original names, sizes and SHA-256 hashes. |
| body | Your content, ordinary Markdown. |

Files are written with LF newlines and UTF-8 (with frontmatter values quoted and escaped), so they
diff cleanly in Git and open correctly in any editor.

### Editing files by hand

You may edit any `.md` file outside IdeaVault. On the next **Settings → Storage → Rebuild index &
files**, or when opening the vault on a fresh machine, IdeaVault re-reads files it does not know
about and imports them (titles fall back to the first `# heading` or the filename). Hand edits to a
file that IdeaVault already tracks are overwritten the next time that idea is saved from the app —
the database is authoritative while the app is running.

## Attachments

- Copied into the vault on attach — never referenced from their original location.
- Named after the original file; duplicates get `name (1).ext`, and identical content (same SHA-256)
  is reused instead of copied twice.
- Referenced relatively (`assets/<slug>/file.png`), so the vault stays valid when moved or cloned.
- Images render through Tauri’s asset protocol; PDFs preview in an embedded frame.
- Removing an attachment deletes the managed copy only.

## Import and export

| Action | Where | Behaviour |
| --- | --- | --- |
| Import Markdown folder | Settings → Storage | Walks a folder recursively, creates the folder tree, reads frontmatter (status, tags, favourite, folder), imports `.md`/`.markdown`/`.txt`. Never overwrites existing ideas. |
| Export Markdown | Settings → Storage | Copies `Ideas/**` (including assets) to `IdeaVault-Markdown-Export` in the folder you pick. |
| Export vault (.zip) | Settings → Storage | Zips the whole vault (ideas, attachments, settings, manifest) to a location you choose. |
| Backup now | Settings → Storage | Same zip, stored in `backups/` with history. |
| Restore | Settings → Storage | Copies current `Ideas/`, `database/`, `settings/` into `backups/pre-restore-*`, then extracts the backup. |

## Database

SQLite (WAL) with these tables: `ideas`, `folders`, `tags`, `idea_tags`, `attachments`, `meta`, and
`ideas_fts` (FTS5, `unicode61 remove_diacritics 2`). Indexed text is normalised first:

- ZWNJ / ZWJ / tatweel → space (so `می‌سازم` = `می سازم` = `میسازم` for search)
- Arabic yeh/kaf/teh-marbuta → Persian forms (so `كتاب` finds `کتاب`)
- Arabic harakat removed

Queries become `"token"* AND "token"* …`, which gives prefix matching and mixed-script support.

The database holds no information that is not also in the Markdown files and settings, apart from
tag colours and the sort order of folders.
