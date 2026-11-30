import { create } from "zustand";
import { api, errorMessage } from "@/lib/api";
import { resolveLanguage, setLanguage } from "@/lib/i18n";
import type {
  TaskCounts,
  Bootstrap,
  Counts,
  Folder,
  Idea,
  IdeaInput,
  IdeaList,
  IdeaQuery,
  Settings,
  Tag,
} from "@/lib/types";

export type ViewKind = "dashboard" | "browse" | "search" | "settings" | "tag" | "tasks";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error";
  action?: { label: string; onClick: () => void };
  duration?: number;
}

export interface CrashReport {
  message: string;
  detail?: string;
}

interface NavState {
  view: ViewKind;
  scope: string;
  folderId: string | null;
  tagId: string | null;
  ideaId: string | null;
  settingsTab: string;
}

interface AppStore {
  ready: boolean;
  booting: boolean;
  bootError: string | null;
  boot: Bootstrap | null;
  settings: Settings;
  folders: Folder[];
  tags: Tag[];
  counts: Counts;
  taskCounts: TaskCounts;

  nav: NavState;
  history: NavState[];

  list: IdeaList;
  listLoading: boolean;
  query: IdeaQuery;
  selectedIds: string[];
  searchTerm: string;

  idea: Idea | null;
  ideaLoading: boolean;

  toasts: Toast[];
  commandOpen: boolean;
  quickCaptureOpen: boolean;
  sidebarCollapsed: boolean;

  init: () => Promise<void>;
  refreshMeta: () => Promise<void>;
  refreshList: () => Promise<void>;
  setQuery: (patch: Partial<IdeaQuery>) => Promise<void>;
  navigate: (patch: Partial<NavState>, opts?: { replace?: boolean }) => Promise<void>;
  goBack: () => Promise<void>;
  openIdea: (id: string | null) => Promise<void>;
  reloadIdea: () => Promise<void>;
  saveIdea: (id: string, input: IdeaInput) => Promise<Idea | null>;
  createIdea: (input: IdeaInput) => Promise<Idea | null>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  setSearchTerm: (v: string) => void;
  setCommandOpen: (v: boolean) => void;
  setQuickCapture: (v: boolean) => void;
  toggleSidebar: () => void;
  select: (ids: string[]) => void;
}

const defaultNav: NavState = {
  view: "dashboard",
  scope: "all",
  folderId: null,
  tagId: null,
  ideaId: null,
  settingsTab: "general",
};

const defaultQuery: IdeaQuery = {
  scope: "all",
  sort: "updated",
  desc: true,
  limit: 500,
};

export const useApp = create<AppStore>((set, get) => ({
  ready: false,
  booting: true,
  bootError: null,
  boot: null,
  settings: {} as Settings,
  folders: [],
  tags: [],
  counts: { all: 0, inbox: 0, favorites: 0, archived: 0, trashed: 0, inProgress: 0 },
  taskCounts: { backlog: 0, todo: 0, doing: 0, blocked: 0, done: 0, open: 0, overdue: 0 },

  nav: defaultNav,
  history: [],

  list: { items: [], total: 0 },
  listLoading: false,
  query: defaultQuery,
  selectedIds: [],
  searchTerm: "",

  idea: null,
  ideaLoading: false,

  toasts: [],
  commandOpen: false,
  quickCaptureOpen: false,
  sidebarCollapsed: false,

  async init() {
    set({ booting: true, bootError: null });
    try {
      const boot = await api.bootstrap();
      const startup = boot.settings.startupPage || "dashboard";
      const nav: NavState = {
        ...defaultNav,
        view: startup === "dashboard" ? "dashboard" : "browse",
        scope: startup === "dashboard" ? "all" : startup,
      };
      set({
        boot,
        settings: boot.settings,
        folders: boot.folders,
        tags: boot.tags,
        counts: boot.counts,
        ready: true,
        booting: false,
        sidebarCollapsed: boot.settings.sidebarCollapsed,
        nav,
        query: { ...defaultQuery },
      });
      applyTheme(boot.settings.theme);
      setLanguage(resolveLanguage(boot.settings.language));
      await get().refreshList();
    } catch (e) {
      set({ booting: false, bootError: errorMessage(e) });
    }
  },

  async refreshMeta() {
    try {
      const [folders, tags, counts, taskCounts] = await Promise.all([
        api.folders(),
        api.tags(),
        api.counts(),
        api.taskCounts().catch(() => null),
      ]);
      set({ folders, tags, counts, ...(taskCounts ? { taskCounts } : {}) });
    } catch {
      /* non-fatal */
    }
  },

  async refreshList() {
    const { query, nav } = get();
    set({ listLoading: true });
    try {
      if (nav.view === "search" && get().searchTerm.trim()) {
        const res = await api.search(get().searchTerm.trim(), 100);
        set({ list: res, listLoading: false });
        return;
      }
      const q: IdeaQuery = { ...query };
      if (nav.view === "tag" && nav.tagId) q.tagId = nav.tagId;
      if (nav.folderId) q.folderId = nav.folderId;
      const res = await api.listIdeas(q);
      set({ list: res, listLoading: false });
    } catch (e) {
      set({ listLoading: false });
      get().toast({ title: "Could not load ideas", description: errorMessage(e), variant: "error" });
    }
  },

  async setQuery(patch) {
    set({ query: { ...get().query, ...patch } });
    await get().refreshList();
  },

  async navigate(patch, opts) {
    const current = get().nav;
    const next: NavState = { ...current, ...patch };
    // Leaving the editor for another section clears the open idea.
    if (patch.view && patch.view !== "browse" && patch.view !== "tag" && patch.ideaId === undefined) {
      next.ideaId = null;
    }
    if (patch.ideaId !== undefined) next.ideaId = patch.ideaId;
    const changedContext =
      next.view !== current.view ||
      next.scope !== current.scope ||
      next.folderId !== current.folderId ||
      next.tagId !== current.tagId;
    set({
      nav: next,
      history: opts?.replace ? get().history : [...get().history, current].slice(-30),
      selectedIds: [],
    });
    if (changedContext) {
      set({ query: { ...get().query, scope: next.scope } });
      await get().refreshList();
    }
  },

  async goBack() {
    const hist = get().history;
    if (!hist.length) return;
    const prev = hist[hist.length - 1];
    set({ nav: prev, history: hist.slice(0, -1) });
    await get().refreshList();
  },

  async openIdea(id) {
    if (!id) {
      set((s) => ({ nav: { ...s.nav, ideaId: null }, idea: null }));
      return;
    }
    set((s) => ({ nav: { ...s.nav, ideaId: id }, ideaLoading: true, selectedIds: [] }));
    try {
      const idea = await api.getIdea(id);
      set({ idea, ideaLoading: false });
    } catch (e) {
      set({ ideaLoading: false });
      get().toast({ title: "Could not open idea", description: errorMessage(e), variant: "error" });
    }
  },

  async reloadIdea() {
    const id = get().nav.ideaId;
    if (!id) return;
    try {
      const idea = await api.getIdea(id);
      set({ idea });
    } catch {
      /* ignore */
    }
  },

  async saveIdea(id, input) {
    try {
      const idea = await api.updateIdea(id, input);
      set({ idea });
      await get().refreshMeta();
      return idea;
    } catch (e) {
      get().toast({ title: "Could not save", description: errorMessage(e), variant: "error" });
      return null;
    }
  },

  async createIdea(input) {
    try {
      const idea = await api.createIdea(input);
      await Promise.all([get().refreshMeta(), get().refreshList()]);
      return idea;
    } catch (e) {
      get().toast({ title: "Could not create idea", description: errorMessage(e), variant: "error" });
      return null;
    }
  },

  async updateSettings(patch) {
    const prev = get().settings;
    const optimistic = { ...prev, ...patch } as Settings;
    set({ settings: optimistic });
    if (patch.theme) applyTheme(patch.theme);
    if (patch.language) setLanguage(patch.language);
    if (patch.sidebarCollapsed !== undefined) set({ sidebarCollapsed: patch.sidebarCollapsed });
    try {
      const next = await api.settingsSet(patch as Record<string, unknown>);
      set({ settings: next });
    } catch (e) {
      set({ settings: prev });
      get().toast({ title: "Could not save setting", description: errorMessage(e), variant: "error" });
    }
  },

  toast(t) {
    const id = Math.random().toString(36).slice(2);
    set({ toasts: [...get().toasts, { ...t, id }] });
    const duration = t.duration ?? 4200;
    if (duration > 0) {
      setTimeout(() => get().dismissToast(id), duration);
    }
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },

  setSearchTerm(v) {
    set({ searchTerm: v });
  },
  setCommandOpen(v) {
    set({ commandOpen: v });
  },
  setQuickCapture(v) {
    set({ quickCaptureOpen: v });
  },
  toggleSidebar() {
    const next = !get().sidebarCollapsed;
    set({ sidebarCollapsed: next });
    void get().updateSettings({ sidebarCollapsed: next });
  },
  select(ids) {
    set({ selectedIds: ids });
  },
}));

export function applyTheme(theme: Settings["theme"]) {
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && systemDark);
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

if (typeof window !== "undefined") {
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      const s = useApp.getState().settings;
      if (s?.theme === "system") applyTheme("system");
    });
}

// Dev-only handle for debugging in the WebView console.
if (typeof window !== "undefined" && (import.meta as any).env?.DEV) {
  (window as any).__ivStore = useApp;
}
