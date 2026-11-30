# Development

## Environment

| Tool | Version used | Notes |
| --- | --- | --- |
| Node.js | 20+ | `npm` 10+ |
| Rust | stable (1.77.2+) | MSVC toolchain recommended; a GNU (MinGW-w64) toolchain also works — see below |
| Tauri CLI | 2.x | `@tauri-apps/cli` is a dev dependency |
| Git | any | needed only at runtime for the GitHub backup feature |

Windows also needs **WebView2** (preinstalled on Windows 11; the installer bootstraps it) and a C
toolchain:

- **MSVC (standard):** “Desktop development with C++” workload from Visual Studio Build Tools 2022.
- **GNU (what this machine used):** MinGW-w64 14 (UCRT, POSIX, SEH) plus
  `rustup default stable-x86_64-pc-windows-gnu`, and `src-tauri/.cargo/config.toml` pointing
  `linker`/`ar` at the MinGW `bin` folder. Adjust or delete that file on your machine —
  with the MSVC toolchain it must not be present.

## Commands

```powershell
npm install            # install frontend dependencies
npm run desktop:dev    # Tauri app with hot reload (Vite on :1420)
npm run dev            # frontend only, in a browser (backend calls will fail by design)
npm run build          # tsc -b + vite build
npm run typecheck      # types only
npm test               # Vitest (unit tests for the Markdown layer)
npm run desktop:build  # release build + NSIS installer
npm run installer      # release build, NSIS bundle only
```

Rust-side checks:

```powershell
cd src-tauri
cargo check
cargo test
```

## Architecture

```
┌────────────────────────────── React + TypeScript ──────────────────────────────┐
│  pages/        Dashboard · Browse · Editor · Settings                          │
│  components/   layout (Sidebar) · ideas (IdeaCard) · editor (RichText, …)      │
│  store/        Zustand store: bootstrap data, navigation, list, toasts         │
│  lib/          api.ts (typed invoke wrappers) · types.ts · markdown.ts · utils │
└───────────────────────────────────┬────────────────────────────────────────────┘
                                    │  Tauri IPC (typed commands)
┌───────────────────────────────────▼────────────────────────────────────────────┐
│  commands.rs   thin command layer: locking, events, dialogs, file dialogs      │
│  repo.rs       ideas / folders / tags / search / markdown mirroring            │
│  db.rs         connection, schema + migrations, FTS helpers, normalisation     │
│  markdown.rs   YAML frontmatter serialise/parse (portable idea files)          │
│  attachments.rs  managed asset storage, hashing, previews metadata             │
│  vault.rs      vault layout, safe path resolution, settings file               │
│  backup.rs     zip backup / restore / export                                   │
│  git.rs        git CLI wrapper (no shell), token via GIT_ASKPASS               │
│  github.rs     REST API (ureq + rustls), token in Windows Credential Manager   │
│  samples.rs    demo content                                                    │
└────────────────────────────────────────────────────────────────────────────────┘
```

### Key decisions

- **Markdown is the record, SQLite the index.** Every write updates the row, the FTS entry and the
  `.md` file (atomically, through a temp file). The database can be rebuilt from the files, so no
  idea can be lost to a corrupted index.
- **Relative attachments.** Attachments are copied into `Ideas/<folder>/assets/<slug>/` and
  referenced relatively in the Markdown, so a vault stays valid when moved or cloned.
- **Per-paragraph direction.** Content uses `unicode-bidi: plaintext`, so each paragraph follows its
  own first strong character. The shell stays LTR. Vazirmatn is bundled for Persian rendering.
- **Search normalisation.** Indexed text is normalised (ZWNJ/ZWJ → space, Arabic yeh/kaf → Persian,
  harakat removed) and the query is tokenised into a quoted prefix expression, so
  `می‌سازم`, `می سازم` and `AI Agent` all match.
- **No shell, ever.** Git is invoked with an argument vector, `GIT_TERMINAL_PROMPT=0`, a disabled
  credential helper, and a temporary `GIT_ASKPASS` script that reads the token from the child
  process environment — the token never appears in an argument, `.git/config` or a log line.
- **Safe paths.** Every user-supplied relative path is component-checked and canonicalised against
  the vault root (`vault.rs::resolve`); attachments are renamed rather than overwritten.
- **Deletion is reversible.** Ideas go to trash (`deleted_at`) with an undo toast; deleting a folder
  asks what should happen to its ideas first.

### Internationalisation

- `src/lib/i18n/index.ts` holds `t(key, vars)`, `tn(singular, plural, n)`, `setLanguage()` and
  `localeForDate()`. **Keys are the English source strings**, so an untranslated string falls back to
  English instead of showing a raw key.
- Translations live in `src/lib/i18n/fa.ts` and `ar.ts`. `scripts/i18n-audit.mjs` reports keys used in
  the UI that are missing from either dictionary; `scripts/i18n-codemod.mjs` wraps new JSX text in
  `t("…")` (idempotent, TypeScript AST based).
- The active language is stored in `settings.json`; `setLanguage` also sets `<html lang dir>`. The app
  shell flips to RTL for fa/ar through a small logical-property shim in `index.css`
  (`[dir="rtl"] .ml-auto { … }`) — content blocks keep per-paragraph direction via
  `unicode-bidi: plaintext`, so an English paragraph inside a Persian document still reads LTR.

### Frontend notes

- `store/useApp.ts` is the single source of navigation and list state; the URL mirrors the selected
  idea (`/idea/:id`).
- The editor converts Markdown ⇄ HTML with `marked` + `turndown`, and TipTap holds the rich view.
  Autosave is debounced at 900 ms and also flushed on blur, `Ctrl + S`, navigation and window close.
- Every command is a typed wrapper in `lib/api.ts`; no `invoke` string is repeated in components.

## Testing

- `cargo test` covers the Markdown frontmatter round-trip and plain-Markdown import parsing.
- `npm test` (Vitest) covers Markdown ⇄ HTML conversion helpers.
- Manual acceptance checks are listed in [BUILD.md](BUILD.md#verification-checklist).

## Project layout

```
IdeaVault/
├── src/                    React frontend
├── src-tauri/              Rust backend
│   ├── src/               modules listed above
│   ├── capabilities/       Tauri v2 permissions
│   ├── icons/              generated icon set (ico, png, store logos)
│   ├── installer/          NSIS header/sidebar bitmaps
│   └── tauri.conf.json     window, CSP, bundle & NSIS configuration
├── branding/               logo sources and exports
├── scripts/                brand asset generator
└── *.md                    documentation
```
