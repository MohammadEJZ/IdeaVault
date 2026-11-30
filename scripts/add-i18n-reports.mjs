// Adds report / archive translations to fa and ar dictionaries.
import { readFileSync, writeFileSync } from "node:fs";

const fa = {
  Export: "خروجی",
  "Export report": "خروجی گزارش",
  "A print-quality PDF with your chosen language, or an Excel workbook with every field.":
    "یک PDF با کیفیت چاپ به زبان انتخابی، یا فایل اکسل با همهٔ فیلدها.",
  "Designed report, print quality": "گزارش طراحی‌شده، کیفیت چاپ",
  "Spreadsheet with all fields": "صفحه‌گسترده با همهٔ فیلدها",
  "Report language": "زبان گزارش",
  "Every folder": "همهٔ پوشه‌ها",
  "From date": "از تاریخ",
  "To date": "تا تاریخ",
  "Include the full Markdown content": "متن کامل Markdown هم بیاید",
  "Turn this off for a compact summary of titles and metadata.": "برای خلاصهٔ کوتاه از عنوان و مشخصات، خاموش کنید.",
  "The PDF is rendered from a self-contained template with the Vazirmatn font embedded, so Persian and Arabic never break.":
    "PDF از یک قالب مستقل با فونت وزیرمتن ساخته می‌شود تا فارسی و عربی هرگز به‌هم نریزد.",
  "One row per idea with status, folder, tags, attachments and dates — opens in Excel, LibreOffice or Numbers.":
    "هر ایده یک ردیف با وضعیت، پوشه، برچسب‌ها، پیوست‌ها و تاریخ‌ها — در Excel، LibreOffice یا Numbers باز می‌شود.",
  "PDF rendering uses the system browser in headless mode.":
    "ساخت PDF از مرورگر سیستم در حالت بی‌سر استفاده می‌کند.",
  Generated: "تولید شده",
  "Create PDF": "ساخت PDF",
  "Create Excel": "ساخت اکسل",
  "Report saved": "گزارش ذخیره شد",
  "Open file": "باز کردن فایل",
  "Could not create the report": "ساخت گزارش ممکن نشد",
  "Task archived": "تسک بایگانی شد",
  "Task restored": "تسک بازیابی شد",
  "Could not archive": "بایگانی ممکن نشد",
  "Back to board": "بازگشت به برد",
  "No archived tasks in this range.": "در این بازه تسک بایگانی‌شده‌ای نیست.",
};

const ar = {
  Export: "تصدير",
  "Export report": "تصدير تقرير",
  "A print-quality PDF with your chosen language, or an Excel workbook with every field.":
    "ملف PDF بجودة الطباعة باللغة التي تختارها، أو مصنف Excel بكل الحقول.",
  "Designed report, print quality": "تقرير مصمم بجودة الطباعة",
  "Spreadsheet with all fields": "جدول بكل الحقول",
  "Report language": "لغة التقرير",
  "Every folder": "كل المجلدات",
  "From date": "من تاريخ",
  "To date": "إلى تاريخ",
  "Include the full Markdown content": "تضمين نص Markdown كاملًا",
  "Turn this off for a compact summary of titles and metadata.": "أوقفه لملخص مختصر للعناوين والبيانات.",
  "The PDF is rendered from a self-contained template with the Vazirmatn font embedded, so Persian and Arabic never break.":
    "يُبنى PDF من قالب مستقل مع خط Vazirmatn مضمّنًا، فلا تتفكك الفارسية والعربية أبدًا.",
  "One row per idea with status, folder, tags, attachments and dates — opens in Excel, LibreOffice or Numbers.":
    "صف لكل فكرة مع الحالة والمجلد والوسوم والمرفقات والتواريخ — يُفتح في Excel أو LibreOffice أو Numbers.",
  "PDF rendering uses the system browser in headless mode.":
    "يستخدم إنشاء PDF متصفح النظام في الوضع الخفي.",
  Generated: "أُنشئ",
  "Create PDF": "إنشاء PDF",
  "Create Excel": "إنشاء Excel",
  "Report saved": "حُفظ التقرير",
  "Open file": "فتح الملف",
  "Could not create the report": "تعذّر إنشاء التقرير",
  "Task archived": "أُرشفت المهمة",
  "Task restored": "استُعيدت المهمة",
  "Could not archive": "تعذّرت الأرشفة",
  "Back to board": "العودة إلى اللوحة",
  "No archived tasks in this range.": "لا مهام مؤرشفة في هذا النطاق.",
};

const keyRe = new RegExp('^\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([A-Za-z_][A-Za-z0-9_]*))\\s*:');

function add(file, mapping) {
  let src = readFileSync(file, "utf8");
  const existing = new Set();
  for (const line of src.split("\n")) {
    const m = line.match(keyRe);
    if (!m) continue;
    try {
      existing.add(m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : m[2]);
    } catch {
      /* ignore */
    }
  }
  const entries = Object.entries(mapping)
    .filter(([k]) => !existing.has(k))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join("\n");
  if (!entries) {
    console.log(file, "nothing new");
    return;
  }
  const idx = src.trimEnd().lastIndexOf("};");
  src = src.trimEnd().slice(0, idx) + "\n" + entries + "\n};\n";
  writeFileSync(file, src);
  console.log(file, "added", Object.keys(mapping).length);
}

add("src/lib/i18n/fa.ts", fa);
add("src/lib/i18n/ar.ts", ar);
