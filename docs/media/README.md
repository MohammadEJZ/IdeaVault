# Media · رسانه

> The MP4s are attached to the GitHub Release (not committed): the repository keeps only the
> thumbnails and the scripts that regenerate everything.

## Demo videos · ویدیوی معرفی

| File | Size | Use |
| --- | --- | --- |
| `ideavault-demo-fa-16x9.mp4` | 1920×1080 | YouTube, website, LinkedIn feed (landscape) |
| `ideavault-demo-en-16x9.mp4` | 1920×1080 | same, English captions |
| `ideavault-demo-ar-16x9.mp4` | 1920×1080 | same, Arabic captions |
| `ideavault-demo-fa-1x1.mp4` | 1080×1080 | LinkedIn square post |
| `ideavault-demo-en-1x1.mp4` | 1080×1080 | LinkedIn square post |
| `ideavault-demo-ar-1x1.mp4` | 1080×1080 | LinkedIn square post |

All clips: H.264 (yuv420p) + AAC stereo, 30 fps, ~90 s, fast-start enabled, background music
generated for this project (no third-party audio — no licence issues).

Thumbnails (`thumbs/ideavault-thumb-<lang>.png`, 1280×720) are ready for YouTube and link previews.

## How they were made

```powershell
node scripts/promo/capture2.mjs   # drives the app through CDP and records the screen
python scripts/promo/music.py     # generates the background track
python scripts/promo/compose2.py  # captions, device frame, music → six MP4s + thumbnails
```

`linkedin-post.md` holds ready-to-paste post text in Persian, English and Arabic.
