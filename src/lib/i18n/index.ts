import { fa } from "./fa";
import { ar } from "./ar";

export type Lang = "en" | "fa" | "ar";

export const LANGS: { id: Lang; native: string; english: string; dir: "ltr" | "rtl" }[] = [
  { id: "en", native: "English", english: "English", dir: "ltr" },
  { id: "fa", native: "فارسی", english: "Persian", dir: "rtl" },
  { id: "ar", native: "العربية", english: "Arabic", dir: "rtl" },
];

const DICTS: Record<Lang, Record<string, string>> = { en: {}, fa, ar };

let current: Lang = "en";

export function getLanguage(): Lang {
  return current;
}

export function isRtlLang(lang: Lang = current): boolean {
  return lang === "fa" || lang === "ar";
}

/** Pick the best initial language from the saved setting or the OS locale. */
export function resolveLanguage(saved?: string | null): Lang {
  if (saved === "fa" || saved === "ar" || saved === "en") return saved;
  const nav = (navigator.language || "").toLowerCase();
  if (nav.startsWith("fa")) return "fa";
  if (nav.startsWith("ar")) return "ar";
  return "en";
}

export function setLanguage(lang: Lang) {
  current = lang;
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang === "en" ? "en" : lang;
    document.documentElement.dir = isRtlLang(lang) ? "rtl" : "ltr";
  }
}

/**
 * Translate a UI string. Keys are the English source text, so an untranslated string
 * simply falls back to English. `{name}` placeholders are substituted from `vars`.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  if (!key) return "";
  const dict = DICTS[current];
  let out = dict[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{${k}}`).join(localizeDigits(String(v)));
    }
  }
  return out;
}

/** Convert Latin digits to Eastern Arabic / Persian numerals for fa and ar. */
export function localizeDigits(text: string, lang: Lang = current): string {
  if (lang === "en") return text;
  const base = lang === "fa" ? 0x06f0 : 0x0660;
  return text.replace(/[0-9]/g, (d) => String.fromCharCode(base + Number(d)));
}

/** BCP-47 locale for date formatting in the current UI language. */
export function localeForDate(lang: Lang = current): string {
  /* Gregorian calendar with Persian/Arabic numerals — matches the stored dates. */
  return lang === "fa" ? "fa-IR-u-ca-gregory" : lang === "ar" ? "ar-u-ca-gregory" : "en-GB";
}

/** Translate with a count, choosing singular/plural keys when they exist. */
export function tn(singular: string, plural: string, n: number, vars?: Record<string, string | number>) {
  return t(n === 1 ? singular : plural, { n, ...vars });
}

/** Status labels used across the app. */
export const STATUS_LABELS: Record<string, string> = {
  inbox: "Inbox",
  exploring: "Exploring",
  planned: "Planned",
  in_progress: "In progress",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

export function statusLabel(status: string): string {
  return t(STATUS_LABELS[status] ?? status);
}

export { fa, ar };
