# IdeaVault 1.0.0

**Capture ideas. Build possibilities.**
ایده‌ها را ثبت کن. امکان‌ها را بساز. · سجّل الأفكار. اصنع الإمكانات.

A private, local-first idea library for Windows — ideas stored as plain Markdown, searchable,
backed up to your own GitHub repository if you want, and fully usable offline.

## Download

| File | What it is |
| --- | --- |
| `IdeaVault_1.0.0_x64-setup.exe` | Windows 10/11 64-bit installer (choose the install folder, desktop + Start Menu shortcuts) |
| `SHA256SUMS.txt` | Verify your download |

No Node.js, Rust or Git is required to run it. Your ideas are **not** stored in the install folder —
they live in `Documents\IdeaVault`, so installing, updating or uninstalling never touches them.

## Highlights

- **Capture in seconds** — `Ctrl + Shift + Space` from anywhere in Windows.
- **Organise** — nested folders, tags, seven statuses, favourites, five priority levels.
- **Write** — Markdown editor with autosave, checklists, tables, code and per-paragraph direction.
- **Persian, Arabic, English** — full right-to-left interface; Vazirmatn bundled offline.
- **Attachments & covers** — images, PDFs, documents, audio, video; cover images and a gallery view.
- **Tasks** — Kanban board with an enforced workflow, linked to ideas and folders, archivable.
- **Search** — SQLite FTS5 across titles, content, tags, folders and attachment names.
- **Reports** — print-quality PDF in three languages and real Excel workbooks.
- **Backups** — one-click zip backups with restore, plus optional GitHub sync.

## Demo videos

- Persian: `ideavault-demo-fa-16x9.mp4` (YouTube) · `ideavault-demo-fa-1x1.mp4` (LinkedIn)
- English: `ideavault-demo-en-16x9.mp4` · `ideavault-demo-en-1x1.mp4`
- Arabic: `ideavault-demo-ar-16x9.mp4` · `ideavault-demo-ar-1x1.mp4`
- Thumbnails: `ideavault-thumb-{fa,en,ar}.png` (1280×720)

## Notes

- Built with Tauri 2, Rust, React and SQLite.
- No account, no telemetry, no analytics; the network is used only for a GitHub repository you
  connect yourself.
- Source code: this repository (MIT). Usage guide: `USAGE.md`, in Persian, English and Arabic.
