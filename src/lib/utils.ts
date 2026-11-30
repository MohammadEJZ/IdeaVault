import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { convertFileSrc } from "@tauri-apps/api/core";
import { t } from "@/lib/i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const RTL_RE = /[֐-׿؀-ۿ܀-ݏݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const LTR_RE = /[A-Za-zÀ-ɏͰ-֏ऀ-῿Ⰰ-퟿]/;

/** First strong character decides the paragraph direction (Unicode P2/P3). */
export function detectDirection(text: string): "rtl" | "ltr" {
  for (const ch of text) {
    if (RTL_RE.test(ch)) return "rtl";
    if (LTR_RE.test(ch)) return "ltr";
  }
  return "ltr";
}

export function isRtlText(text: string): boolean {
  return detectDirection(text) === "rtl";
}

export function assetUrl(absPath: string | null | undefined): string | null {
  if (!absPath) return null;
  try {
    return convertFileSrc(absPath);
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

export function formatDate(iso: string, style: "short" | "long" | "time" = "short"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (style === "time") {
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }
  if (style === "long") {
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function relativeTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return "";
  const diff = Date.now() - d;
  const min = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  const tr = (key: string, n?: number) => t(key, n === undefined ? undefined : { n });
  if (diff < min) return tr("just now");
  if (diff < hour) return tr("{n}m ago", Math.floor(diff / min));
  if (diff < day) return tr("{n}h ago", Math.floor(diff / hour));
  if (diff < day * 7) return tr("{n}d ago", Math.floor(diff / day));
  if (diff < day * 30) return tr("{n}w ago", Math.floor(diff / (day * 7)));
  return formatDate(iso);
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function debounce<F extends (...args: never[]) => void>(fn: F, ms: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wrapped = (...args: Parameters<F>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return wrapped;
}

export function highlightTerms(text: string, terms: string[]): { text: string; hit: boolean }[] {
  if (!terms.length) return [{ text, hit: false }];
  const escaped = terms
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(Boolean);
  if (!escaped.length) return [{ text, hit: false }];
  const re = new RegExp(`(${escaped.join("|")})`, "giu");
  return text
    .split(re)
    .filter((p) => p !== "")
    .map((part) => ({ text: part, hit: re.test(part) && escaped.some((e) => new RegExp(`^${e}$`, "iu").test(part)) }));
}

export function isMac() {
  return navigator.platform.toLowerCase().includes("mac");
}

export function modKey() {
  return isMac() ? "⌘" : "Ctrl";
}

export function slugSafe(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/** Join a vault-relative path with the vault root (Windows-safe). */
export function vaultAbs(vaultPath: string, rel: string | null | undefined): string | null {
  if (!rel) return null;
  if (/^[a-zA-Z]:[\/]/.test(rel) || rel.startsWith("\\\\")) return rel;
  if (!vaultPath) return null;
  const sep = vaultPath.includes("\\") ? "\\" : "/";
  return `${vaultPath.replace(/[\/]+$/, "")}${sep}${rel.replace(/^[\/]+/, "").replace(/\//g, sep)}`;
}

/**
 * Rewrite relative asset references inside rendered Markdown so the webview can load them
 * through the Tauri asset protocol.
 */
export function resolveContentAssets(
  html: string,
  refs: { relPath: string; absPath: string }[]
): string {
  if (!refs.length) return html;
  return html.replace(/(<img\b[^>]*?\bsrc=")([^"]+)(")/gi, (match, pre, src: string, post) => {
    if (/^(https?:|data:|blob:|asset:|[a-zA-Z]:)/i.test(src)) return match;
    const decoded = decodeURI(src).replace(/^\.\//, "");
    const hit = refs.find(
      (r) => r.relPath === decoded || r.relPath.endsWith(`/${decoded}`) || r.relPath.endsWith(decoded)
    );
    if (!hit) return match;
    return `${pre}${assetUrl(hit.absPath) ?? src}${post}`;
  });
}
