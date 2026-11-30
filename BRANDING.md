# Branding

## The mark — “The Vault Spark”

A squircle vault face with a dial ring whose keyhole is a **lightbulb**. The ring with its four bolts
reads as storage and security; the bulb at the exact centre reads as the idea. Around it, three
small amber sparks suggest a thought igniting.

It is built from three elements only — ring, bulb, sparks — so it survives at 16 px, where it
reduces to a bright ring around a white dot: recognisable, high contrast, and unmistakably the same
mark as at 1024 px.

## Palette

| Colour | Hex | HSL | Role |
| --- | --- | --- | --- |
| Midnight | `#141B3A` | 231 42% 12% | Sidebar, brand surfaces, installer art |
| Deep Navy | `#0E1329` | 231 40% 8% | Dark theme background, logo tile |
| Electric Indigo | `#4F6BFF` | 231 88% 57% | Primary action, focus, active state |
| Indigo Light | `#7C93FF` | 231 100% 74% | Ring gradient start, dark-theme primary |
| Warm Amber | `#F5A524` | 34 92% 50% | The spark: favourites, “in progress”, highlights |
| Amber Light | `#FFD37A` | 38 100% 74% | Decorative spark only |
| Paper | `#F7F8FA` | 220 33% 97% | Light theme background |
| Slate Text | `#1B2136` | 231 35% 14% | Light theme foreground |
| Muted Slate | `#6B7480` | 228 12% 46% | Secondary text |

Amber is deliberately rationed: favourites, one status, one accent in the logo. Everything else is
navy, indigo and neutral grey, so the interface reads as a tool rather than a dashboard.

Status colours: inbox `slate`, exploring `sky`, planned `indigo`, in progress `amber`,
on hold `rose`, completed `emerald` — each at ~10% alpha for the chip background.

## Typography

| Use | Family |
| --- | --- |
| Latin UI and content | **Inter** (system fallback: Segoe UI) |
| Persian / Arabic content | **Vazirmatn Variable** (bundled, SIL OFL 1.1) |
| Code, Markdown source, paths | JetBrains Mono → Cascadia Code → Consolas |

Font stack: `Inter, "Vazirmatn Variable", Vazirmatn, "Segoe UI", system-ui, sans-serif`, with
`unicode-bidi: plaintext` on content so each paragraph picks its own direction. Persian content is
never forced into an LTR rendering, and the shell never flips to RTL.

Sizes: 27 px document title, 19 px page title, 13.5 px card title, 15 px content body,
12.5 px controls, 10.5 px metadata. Letter-spacing tightens slightly at display sizes
(−0.025em) and opens at small caps labels (+0.08em).

## Voice

Short, declarative, calm. “Capture ideas. Build possibilities.” — two clauses, no exclamation marks,
no gamification. Empty states tell you what to do next, in one sentence. Errors say what happened
and what to do, never blame the user.

## Files

```
branding/
├── svg/
│   ├── ideavault-mark.svg              primary mark, gradient tile
│   ├── ideavault-mark-mono.svg         single-colour, for dark or light backgrounds
│   ├── ideavault-wordmark-dark.svg     mark + wordmark on light surfaces
│   └── ideavault-wordmark-light.svg    mark + wordmark on dark surfaces
├── png/
│   ├── ideavault-{16,24,32,48,64,128,256,512,1024}.png
│   └── ideavault-wordmark-{dark,light}.png
└── windows/
    ├── ideavault.ico                   multi-resolution 16–256 (PNG-in-ICO)
    └── icon-{16,32,48,64,128,256}.png

src-tauri/icons/          Tauri icon set (generated with `tauri icon`)
├── icon.ico              16, 24, 32, 48, 64, 128, 256 px
├── 32x32.png, 128x128.png, 128x128@2x.png
└── Square*/StoreLogo.png Windows Store variants

src-tauri/installer/
├── header.bmp            150×57 installer header
└── sidebar.bmp           164×314 installer sidebar

src/assets/mark.svg       in-app sidebar logo (inline SVG)
public/brand/mark.svg     copy for the webview
```

## Usage

- **Clear space:** at least half the mark’s width on every side.
- **Minimum size:** 16 px for the icon, 24 px for the mark in a lockup, 96 px for the wordmark.
- **Do not** recolour the ring, rotate the mark, add gradients behind the wordmark, place the
  gradient tile on a saturated background, or stretch it — use both provided lockup variants so the
  wordmark always has contrast.
- On photography or busy artwork, use the gradient tile version; on a dark navy surface, the tile can
  be dropped and the ring used alone.

## Regenerating

```powershell
node scripts/brand-gen.mjs
npx tauri icon branding/png/ideavault-1024.png -o src-tauri/icons
```

`scripts/brand.mjs` holds the SVG source of truth; `brand-gen.mjs` renders PNGs with `sharp`, writes
the multi-size `.ico`, and generates the NSIS bitmaps with a small built-in BMP encoder.
