# Plan & progress

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| 1 | Project scaffold, architecture, schema, storage design | ✅ done |
| 2 | Desktop shell: window, sidebar, layout, theme system, logo | ✅ done |
| 3 | Ideas: create/edit/delete/duplicate/archive/favourites/status/tags/folders (nested) | ✅ done |
| 4 | Editor: Markdown + rich text, autosave, metadata, RTL, search indexing | ✅ done |
| 5 | Attachments: picker, drag & drop, images, previews, managed storage | ✅ done |
| 6 | Local storage: SQLite, Markdown mirror, vault management, import/export, backup/restore | ✅ done |
| 7 | Search & dashboard: FTS5, command palette, filters, sorting, grid/list | ✅ done |
| 8 | GitHub: token auth, repo create/connect, commit, push, pull, sync, conflict safety | ✅ done |
| 9 | Branding & polish: logo set, icons, themes, empty states, shortcuts, toasts | ✅ done |
| 10 | Windows installer: NSIS, icons, shortcuts, custom directory, uninstaller | ✅ done |
| 11 | Testing: build, run, feature verification, bug fixing | ⚠️ in progress — see the final report |
| 12 | Multilingual UI: English / Persian / Arabic with full RTL shell | ✅ done |
| 13 | Task management: Kanban board, enforced workflow, idea/folder links, per-idea task list | ✅ done |
| 14 | Cover images + Gallery view | ✅ done |
| 15 | About / developer profile | ✅ done |
| 16 | Task archiving + date filters | ✅ done |
| 17 | PDF (3-language template) and Excel reports | ✅ done |
| 18 | Five-level priority for ideas and tasks | ✅ done |

## Architecture decisions (ADR summary)

- **ADR-1 — Markdown is authoritative, SQLite is an index.** Guarantees exportability and surviving a
  corrupted database. Cost: every write touches the filesystem; mitigated by atomic temp-file writes.
- **ADR-2 — Per-idea attachment folders** (`Ideas/<folder>/assets/<slug>/`) instead of one central
  `Attachments/` directory: relative references survive moves, clones and GitHub.
- **ADR-3 — TipTap + marked/turndown instead of a custom Markdown editor.** Rich editing with a
  portable storage format, no lock-in to a proprietary document model.
- **ADR-4 — Git via the CLI, GitHub via REST.** The CLI gives users a real repository they can use
  with any tool; the REST API is used only for account/repo management.
- **ADR-5 — Credentials in Windows Credential Manager.** No plaintext token anywhere, including
  `.git/config` (token injected through `GIT_ASKPASS` for the duration of a push).
- **ADR-6 — Soft delete with trash.** Protects against misclicks; permanent deletion is always a
  second, explicit action.
- **ADR-7 — Per-paragraph bidi via CSS.** `unicode-bidi: plaintext` handles mixed Persian/English
  paragraphs without a manual toggle, with an override in the editor sidebar.

## Known limitations

- Git is required for GitHub backup and is **not** bundled; the app detects a missing Git and says so.
- Editing a Markdown file outside the app while it is open will be overwritten on the next save of
  that idea. Rebuild/import on startup picks up files the app does not know.
- Sync is deliberately explicit: no background auto-sync and no automatic merge. Conflicts abort the
  pull and explain what to do instead of guessing.
- Pasting an image from the clipboard into the editor is not implemented; use drag & drop or the
  attach button.
- Very large vaults (tens of thousands of attachments) are untested; search is indexed and fine, file
  size totals are computed on demand.
- Only NSIS is produced, not MSI.
