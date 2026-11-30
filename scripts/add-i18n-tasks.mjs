// Appends the tasks / cover / developer translations to the fa and ar dictionaries.
import { readFileSync, writeFileSync } from "node:fs";

const fa = {
  "Cover updated": "کاور به‌روزرسانی شد",
  "Cover removed": "کاور حذف شد",
  "Could not update cover": "به‌روزرسانی کاور ممکن نشد",
  "Only image files can be a cover": "فقط فایل تصویری می‌تواند کاور باشد",
  "Could not upload image": "بارگذاری تصویر ممکن نشد",
  "Cover image": "تصویر کاور",
  "A cover makes the idea easier to recognise in the gallery and on cards.":
    "کاور باعث می‌شود ایده در گالری و روی کارت‌ها زودتر شناخته شود.",
  "No images attached to this idea yet.": "هنوز تصویری به این ایده پیوست نشده است.",
  "Upload an image": "بارگذاری تصویر",
  "Current cover": "کاور فعلی",
  Upload: "بارگذاری",
  Tasks: "تسک‌ها",
  "Developer details saved": "اطلاعات توسعه‌دهنده ذخیره شد",
  "Could not open link": "باز کردن پیوند ممکن نشد",
  "Local-first": "محلی‌اول",
  Developer: "توسعه‌دهنده",
  "Who made this app, and how to reach them.": "چه کسی این برنامه را ساخته و چطور با او در تماس باشیم.",
  "Add your name": "نام خود را اضافه کنید",
  "Designer & developer": "طراح و توسعه‌دهنده",
  "No GitHub set": "گیت‌هاب تنظیم نشده",
  "No email set": "ایمیل تنظیم نشده",
  Website: "وب‌سایت",
  Edit: "ویرایش",
  Name: "نام",
  "Your name": "نام شما",
  Role: "سمت",
  Email: "ایمیل",
  Save: "ذخیره",
  "Gallery view": "نمای گالری",
  "Gallery — cover images": "گالری — تصاویر کاور",
  "Change cover": "تغییر کاور",
  "Add a cover": "افزودن کاور",
  "Could not load tasks": "بارگذاری تسک‌ها ممکن نشد",
  "This task cannot move there yet": "این تسک هنوز نمی‌تواند به آنجا برود",
  "Follow the workflow: {path}": "مسیر ورک‌فلو: {path}",
  "Task completed": "تسک کامل شد",
  "Could not move task": "جابه‌جایی تسک ممکن نشد",
  "A workflow from idea to done — every task can be linked to an idea and a folder.":
    "یک ورک‌فلو از ایده تا انجام — هر تسک می‌تواند به یک ایده و یک پوشه وصل شود.",
  overdue: "گذشته از موعد",
  "New task": "تسک جدید",
  "Search tasks…": "جست‌وجو در تسک‌ها…",
  "All folders": "همهٔ پوشه‌ها",
  "No tasks yet": "هنوز تسکی نیست",
  "Tasks turn an idea into something you can actually finish. Create one and link it to an idea.":
    "تسک‌ها ایده را به کاری قابل‌اتمام تبدیل می‌کنند. یکی بسازید و به یک ایده وصل کنید.",
  "Example tasks added": "تسک‌های نمونه اضافه شد",
  "Nothing to seed": "چیزی برای افزودن نبود",
  "Could not add examples": "افزودن نمونه‌ها ممکن نشد",
  "Add examples": "افزودن نمونه",
  "Add task": "افزودن تسک",
  "Drop a task here": "تسک را اینجا رها کنید",
  "Delete this task?": "این تسک حذف شود؟",
  "Task deleted": "تسک حذف شد",
  "Could not delete": "حذف ممکن نشد",
  "Task actions": "اقدام‌های تسک",
  "Task updated": "تسک به‌روزرسانی شد",
  "Task created": "تسک ساخته شد",
  "Could not save task": "ذخیرهٔ تسک ممکن نشد",
  "Edit task": "ویرایش تسک",
  "Link it to an idea so it shows up in that idea’s page.":
    "آن را به یک ایده وصل کنید تا در صفحهٔ همان ایده دیده شود.",
  "What needs to be done?": "چه کاری باید انجام شود؟",
  Notes: "یادداشت",
  "Optional details": "جزئیات اختیاری",
  "Linked idea": "ایدهٔ متصل",
  None: "هیچ‌کدام",
  "Filter ideas…": "فیلتر ایده‌ها…",
  "Linked folder": "پوشهٔ متصل",
  "Due date": "تاریخ سررسید",
  "Create task": "ساخت تسک",
  "No tasks linked yet — add one": "هنوز تسکی وصل نشده — یکی اضافه کنید",
  "Advance task": "پیش‌بردن تسک",
  Backlog: "بک‌لاگ",
  "To do": "برای انجام",
  Blocked: "مسدود",
  Done: "انجام‌شده",
};

const ar = {
  "Cover updated": "تم تحديث الغلاف",
  "Cover removed": "أُزيل الغلاف",
  "Could not update cover": "تعذّر تحديث الغلاف",
  "Only image files can be a cover": "الملفات المصوّرة فقط تصلح غلافًا",
  "Could not upload image": "تعذّر رفع الصورة",
  "Cover image": "صورة الغلاف",
  "A cover makes the idea easier to recognise in the gallery and on cards.":
    "الغلاف يجعل الفكرة أسهل تمييزًا في المعرض وعلى البطاقات.",
  "No images attached to this idea yet.": "لا صور مرفقة بهذه الفكرة بعد.",
  "Upload an image": "ارفع صورة",
  "Current cover": "الغلاف الحالي",
  Upload: "رفع",
  Tasks: "المهام",
  "Developer details saved": "حُفظت بيانات المطوّر",
  "Could not open link": "تعذّر فتح الرابط",
  "Local-first": "محلي أولًا",
  Developer: "المطوّر",
  "Who made this app, and how to reach them.": "من صنع هذا التطبيق وكيف تتواصل معه.",
  "Add your name": "أضف اسمك",
  "Designer & developer": "مصمّم ومطوّر",
  "No GitHub set": "لم يُضبط GitHub",
  "No email set": "لم يُضبط البريد",
  Website: "الموقع",
  Edit: "تعديل",
  Name: "الاسم",
  "Your name": "اسمك",
  Role: "الدور",
  Email: "البريد الإلكتروني",
  Save: "حفظ",
  "Gallery view": "عرض المعرض",
  "Gallery — cover images": "معرض — صور الأغلفة",
  "Change cover": "تغيير الغلاف",
  "Add a cover": "إضافة غلاف",
  "Could not load tasks": "تعذّر تحميل المهام",
  "This task cannot move there yet": "لا يمكن نقل هذه المهمة إلى هناك بعد",
  "Follow the workflow: {path}": "اتبع سير العمل: {path}",
  "Task completed": "اكتملت المهمة",
  "Could not move task": "تعذّر نقل المهمة",
  "A workflow from idea to done — every task can be linked to an idea and a folder.":
    "سير عمل من الفكرة إلى الإنجاز — كل مهمة يمكن ربطها بفكرة ومجلد.",
  overdue: "متأخرة",
  "New task": "مهمة جديدة",
  "Search tasks…": "ابحث في المهام…",
  "All folders": "كل المجلدات",
  "No tasks yet": "لا مهام بعد",
  "Tasks turn an idea into something you can actually finish. Create one and link it to an idea.":
    "المهام تحوّل الفكرة إلى شيء قابل للإنجاز. أنشئ مهمة واربطها بفكرة.",
  "Example tasks added": "أُضيفت مهام نموذجية",
  "Nothing to seed": "لا شيء لإضافته",
  "Could not add examples": "تعذّرت إضافة الأمثلة",
  "Add examples": "إضافة أمثلة",
  "Add task": "إضافة مهمة",
  "Drop a task here": "أفلِت مهمة هنا",
  "Delete this task?": "حذف هذه المهمة؟",
  "Task deleted": "حُذفت المهمة",
  "Could not delete": "تعذّر الحذف",
  "Task actions": "إجراءات المهمة",
  "Task updated": "حُدِّثت المهمة",
  "Task created": "أُنشئت المهمة",
  "Could not save task": "تعذّر حفظ المهمة",
  "Edit task": "تعديل المهمة",
  "Link it to an idea so it shows up in that idea’s page.":
    "اربطها بفكرة لتظهر في صفحة تلك الفكرة.",
  "What needs to be done?": "ما الذي يجب إنجازه؟",
  Notes: "ملاحظات",
  "Optional details": "تفاصيل اختيارية",
  "Linked idea": "الفكرة المرتبطة",
  None: "بلا",
  "Filter ideas…": "تصفية الأفكار…",
  "Linked folder": "المجلد المرتبط",
  "Due date": "تاريخ الاستحقاق",
  "Create task": "إنشاء مهمة",
  "No tasks linked yet — add one": "لا مهام مرتبطة بعد — أضف واحدة",
  "Advance task": "تقديم المهمة",
  Backlog: "قائمة الانتظار",
  "To do": "للتنفيذ",
  Blocked: "معطّلة",
  Done: "منجزة",
};

const escape = (v) => JSON.stringify(v);

for (const [path, additions] of [
  ["src/lib/i18n/fa.ts", fa],
  ["src/lib/i18n/ar.ts", ar],
]) {
  let src = readFileSync(path, "utf8");
  const existing = new Set();
  for (const line of src.split("\n")) {
    const m = line.match(/^\s*"((?:[^"\\]|\\.)*)"\s*:/);
    if (m) existing.add(JSON.parse('"' + m[1] + '"'));
  }
  const entries = Object.entries(additions)
    .filter(([k]) => !existing.has(k))
    .map(([k, v]) => `  ${escape(k)}: ${escape(v)},`)
    .join("\n");
  if (!entries) {
    console.log(path, "nothing to add");
    continue;
  }
  const idx = src.trimEnd().lastIndexOf("};");
  src = src.trimEnd().slice(0, idx) + entries + "\n};\n";
  writeFileSync(path, src);
  console.log(path, "added", Object.keys(additions).length);
}
