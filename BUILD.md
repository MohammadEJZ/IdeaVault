# Building IdeaVault for Windows

## Prerequisites

1. **Node.js 20+** and npm.
2. **Rust** stable via [rustup](https://rustup.rs). On Windows the default MSVC toolchain is
   recommended:
   ```powershell
   rustup default stable-x86_64-pc-windows-msvc
   ```
   The MSVC target requires the **“Desktop development with C++”** workload:
   ```powershell
   winget install Microsoft.VisualStudio.2022.BuildTools
   ```
   (select *Desktop development with C++* in the installer). A GNU toolchain
   (`stable-x86_64-pc-windows-gnu` + MinGW-w64) also builds this project; see
   `src-tauri/.cargo/config.toml` for the linker configuration used on such a machine.
3. **NSIS** is *not* installed manually — Tauri downloads the bundler and its plugins into
   `src-tauri/target` on the first `build`.

## Build the installer

```powershell
npm install
npm run installer
```

`tauri build` runs `npm run build` first (TypeScript check + Vite production build), compiles the Rust
crate in release mode, then bundles NSIS.

Output:

```
src-tauri\target\release\bundle\nsis\IdeaVault_1.0.0_x64-setup.exe
src-tauri\target\release\IdeaVault.exe            (the app itself)
```

The standalone `.exe` is a portable executable, but the deliverable is the `-setup.exe` installer.

## What the installer does

| Feature | Configuration |
| --- | --- |
| Wizard pages | Welcome → install mode → **destination folder** → progress → finish |
| Install directory | User-selectable; per-machine default is `C:\Program Files\IdeaVault` |
| Per-user option | “Install for me only” writes to `%LOCALAPPDATA%\IdeaVault` (no admin needed) |
| Shortcuts | Desktop + Start Menu (`IdeaVault`), created by the NSIS script |
| Branding | `installerIcon`, 150×57 `headerImage`, 164×314 `sidebarImage` from `branding/` |
| Launch after install | Finish page offers “Launch IdeaVault” |
| WebView2 | Bootstrapped automatically if missing (`downloadBootstrapper`, silent) |
| Uninstaller | Registered in *Apps & features*; removes program files only |

These come from `src-tauri/tauri.conf.json` → `bundle.windows.nsis`:

```json
"installMode": "both",
"installerIcon": "icons/icon.ico",
"headerImage": "installer/header.bmp",
"sidebarImage": "installer/sidebar.bmp",
"startMenuFolder": "IdeaVault"
```

`installMode: "both"` is what enables the destination-folder page for both per-machine and per-user
installs.

## User data is separate from the program

- Program files → install directory (replaced on update, removed on uninstall).
- Ideas, database, attachments, backups → the **vault**, by default
  `%USERPROFILE%\Documents\IdeaVault`, or wherever the user points it.
- Last-vault pointer → `%APPDATA%\IdeaVault\config.json`.
- GitHub token → Windows Credential Manager.

Uninstalling therefore never deletes ideas. There is no “delete my data” checkbox in the installer by
design; removing a vault is always an explicit action inside the app (or in Explorer).

## Versioning

`version` lives in three places that must match:

| File | Field |
| --- | --- |
| `package.json` | `version` |
| `src-tauri/tauri.conf.json` | `version` |
| `src-tauri/Cargo.toml` | `[package] version` |

Bump all three, rebuild, and the installer filename follows (`IdeaVault_1.0.1_x64-setup.exe`).

## Regenerating icons and installer art

```powershell
node scripts/brand-gen.mjs                                   # SVG + PNG + ICO + NSIS bitmaps
npx tauri icon branding/png/ideavault-1024.png -o src-tauri/icons
```

## Verification checklist

Run through this after any release build. Items marked ✅ were verified during development on this
machine; see the final report for the exact scope of testing.

1. Install with a custom directory (e.g. `D:\Applications\IdeaVault`), confirm shortcuts.
2. Launch, create an idea, write mixed Persian/English content, close the app, reopen — content persists.
3. Create nested folders, drag an idea onto a folder, drag a folder into another folder.
4. Attach an image, verify the preview and the file under `Ideas/.../assets/`.
5. Search for a Persian word and for an English word.
6. Export Markdown, re-import it into a second folder.
7. Create a backup, change something, restore the backup.
8. Connect GitHub, create a private repo, sync, verify the commit on github.com.
9. Switch theme to dark and back.
10. Uninstall, confirm the vault folder is still intact.

## Troubleshooting the build

| Symptom | Fix |
| --- | --- |
| `linker 'link.exe' not found` | MSVC build tools missing, or the GNU `.cargo/config.toml` is active on an MSVC setup. |
| `WebView2LoaderStatic.lib` / `dlltool` errors | You are mixing toolchains. Use one consistently (MSVC recommended). |
| NSIS download fails at bundle time | The bundler needs network access once; re-run `npm run installer`. |
| `403` on `tauri build` cache paths | Delete `src-tauri/target` and rebuild. |
| App window blank in dev | `npm run dev` must be running first; `desktop:dev` starts it for you on port 1420. |
