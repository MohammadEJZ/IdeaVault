# IdeaVault

<p align="center">
  <img src="branding/png/ideavault-256.png" width="120" alt="IdeaVault" />
</p>

<h3 align="center">Capture ideas. Build possibilities.</h3>
<p align="center">
  ایده‌ها را ثبت کن. امکان‌ها را بساز. · سجّل الأفكار. اصنع الإمكانات.
</p>

<p align="center">
  <a href="https://github.com/MohammadEJZ/IdeaVault/releases/latest">▶ دمو (فارسی · 16:9)</a> ·
  <a href="https://github.com/MohammadEJZ/IdeaVault/releases/latest">Demo (EN · 16:9)</a> ·
  <a href="https://github.com/MohammadEJZ/IdeaVault/releases/latest">فيديو (AR · 16:9)</a><br/>
  <sub>Square versions for LinkedIn and the videos are attached to the latest Release ·
  Thumbnails: <code>docs/media/thumbs/</code></sub>
</p>

---

# ۱) دانلود و نصب  ·  Download & install

<table>
<tr><td>

**فارسی**

فایل نصب را از صفحهٔ **Releases** دانلود کنید:

**https://github.com/MohammadEJZ/IdeaVault/releases/latest** → `IdeaVault_1.0.0_x64-setup.exe`

- مسیر نصب را در ویزارد می‌توانید تغییر دهید (پیش‌فرض `C:\Program Files\IdeaVault`).
- میان‌بر دسکتاپ و منوی Start ساخته می‌شود؛ در پایان می‌توانید برنامه را اجرا کنید.
- نیازی به نصب Node.js، Rust یا Git **نیست**. WebView2 در صورت نبود، خودکار نصب می‌شود.
- ایده‌های شما در پوشهٔ نصب ذخیره نمی‌شوند: مسیر پیش‌فرض `Documents\IdeaVault` است، پس
  حذف یا به‌روزرسانی برنامه به داده‌ها دست نمی‌زند.
- صحت فایل: `SHA256SUMS.txt` در همان صفحهٔ Releases

</td><td>

**English**

Download the installer from **Releases**:

**https://github.com/MohammadEJZ/IdeaVault/releases/latest** → `IdeaVault_1.0.0_x64-setup.exe`

- The wizard lets you change the install directory (default `C:\Program Files\IdeaVault`).
- Desktop and Start Menu shortcuts are created; you may launch the app at the end.
- **No** Node.js, Rust or Git is required. WebView2 installs automatically if missing.
- Your ideas are never stored in the install folder — the default vault is
  `Documents\IdeaVault`, so uninstalling or updating never touches your data.
- Verify the download: `SHA256SUMS.txt` on the same Releases page

</td></tr>
</table>

---

# ۲) سورس کامل  ·  Full source code

<table>
<tr><td>

**فارسی**

تمام کد پروژه در همین ریپازیتوری است (پوشهٔ `installer/` فقط فایل نصب را دارد):

| مسیر | توضیح |
| --- | --- |
| `src/` | رابط کاربری: React + TypeScript + Tailwind |
| `src-tauri/` | هسته: Rust، SQLite، فایل‌ها، Git، GitHub |
| `branding/` | لوگو و دارایی‌های برند (SVG/PNG/ICO) |
| `docs/` | ویدیو، تصاویر و مستندات |
| `scripts/` | ابزار ساخت آیکون، ترجمه و ویدیو |

اجرای محیط توسعه و ساخت نصب:

```powershell
npm install
npm run desktop:dev      # اجرا با hot reload
npm run installer        # ساخت فایل نصب
```

</td><td>

**English**

The full project lives in this repository (`installer/` holds only the setup file):

| Path | What it is |
| --- | --- |
| `src/` | UI: React + TypeScript + Tailwind |
| `src-tauri/` | Core: Rust, SQLite, files, Git, GitHub |
| `branding/` | Logo and brand assets (SVG/PNG/ICO) |
| `docs/` | Video, screenshots, documentation |
| `scripts/` | Icon, translation and video tooling |

Run and build:

```powershell
npm install
npm run desktop:dev      # run with hot reload
npm run installer        # build the setup file
```

</td></tr>
</table>

---

## What it does · چه می‌کند

<p align="center">
  <img src="docs/screenshots/dashboard-persian.png" alt="IdeaVault dashboard" width="880" />
</p>

| | فارسی | English |
| --- | --- | --- |
| **ثبت سریع** | با `Ctrl + Shift + Space` از هر جای ویندوز ایده ثبت کنید | Capture from anywhere with `Ctrl + Shift + Space` |
| **سازمان** | پوشه‌های تودرتو، برچسب، هفت وضعیت، محبوب‌ها، پنج سطح اولویت | Nested folders, tags, seven statuses, favourites, five priorities |
| **نوشتن** | ویرایشگر Markdown با ذخیرهٔ خودکار و جهت هوشمند متن | Markdown editor with autosave and per-paragraph direction |
| **فارسی و عربی** | رابط سه‌زبانه با چیدمان راست‌به‌چپ و فونت وزیرمتن | English / Persian / Arabic UI with full RTL |
| **پیوست و کاور** | تصویر، PDF، سند، صدا و ویدیو + نمای گالری | Attachments, cover images and a gallery view |
| **تسک‌ها** | برد کانبان با ورک‌فلو، اتصال به ایده و پوشه، بایگانی | Kanban board with a workflow, linked to ideas |
| **جست‌وجو** | جست‌وجوی فارسی/انگلیسی با FTS5 و پالت فرمان | Persian/English FTS5 search and command palette |
| **خروجی** | PDF سه‌زبانه با کیفیت چاپ و فایل Excel | Three-language print-quality PDF and Excel |
| **پشتیبان** | بکاپ zip و همگام‌سازی اختیاری با GitHub | Zip backups and optional GitHub sync |

## Documentation · مستندات

| Document | Contents |
| --- | --- |
| [USAGE.md](USAGE.md) | راهنمای استفاده — فارسی، English, العربية |
| [BUILD.md](BUILD.md) | Windows build and installer generation |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Architecture, modules, commands |
| [STORAGE_FORMAT.md](STORAGE_FORMAT.md) | Vault layout and Markdown format |
| [GITHUB_SETUP.md](GITHUB_SETUP.md) | GitHub backup setup |
| [BRANDING.md](BRANDING.md) | Logo, palette, typography |

## Privacy

No account, no telemetry, no analytics. IdeaVault talks to the network only when **you** connect a
GitHub repository, and then only to your own repository. Your GitHub token is kept in the Windows
Credential Manager.

بدون حساب، بدون تله‌متری، بدون تحلیل. شبکه فقط وقتی خودتان GitHub را وصل کنید استفاده می‌شود.

## Author · نویسنده

**Mohammad Javad Emamjomeh**
[GitHub](https://github.com/MohammadEJZ/) ·
[mj.emamjomeh1@gmail.com](mailto:mj.emamjomeh1@gmail.com) ·
[LinkedIn](https://linkedin.com/in/mohammad-javad-emamjomeh-9a8848320)

## Licence

MIT — see [LICENSE](LICENSE). Bundled: Lucide (ISC), Vazirmatn (SIL OFL 1.1), SQLite (public domain),
TipTap (MIT).
