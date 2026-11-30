# IdeaVault — Windows installer · فایل نصب ویندوز

**File / فایل:** `IdeaVault_1.0.0_x64-setup.exe` (Windows 10/11, 64-bit) — attached to the
**latest GitHub Release**, not committed to the repository.

| فارسی | English |
| --- | --- |
| اجرا کنید، مسیر نصب را انتخاب کنید، نصب را کامل کنید. میان‌بر دسکتاپ و منوی Start ساخته می‌شود. | Run it, choose the install folder, finish. Desktop and Start Menu shortcuts are created. |
| نیاز به Node.js، Rust یا Git نیست. WebView2 خودکار نصب می‌شود. | No Node.js, Rust or Git required; WebView2 installs automatically. |
| داده‌ها در `Documents\IdeaVault` ذخیره می‌شوند، نه در پوشهٔ نصب. | Your vault lives in `Documents\IdeaVault`, never in the install folder. |
| حذف برنامه داده‌ها را پاک نمی‌کند. | Uninstalling does not delete your ideas. |
| صحت فایل را با `SHA256SUMS.txt` بررسی کنید. | Verify with `SHA256SUMS.txt`. |

The full source code is in the repository root (`src/`, `src-tauri/`) — this folder only contains the
ready-to-install build. · سورس کامل در ریشهٔ ریپازیتوری است؛ این پوشه فقط فایل نصب را دارد.
