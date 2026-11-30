import * as React from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "@/store/useApp";
import { Sidebar } from "@/components/layout/Sidebar";
import { CommandPalette } from "@/components/CommandPalette";
import { QuickCapture } from "@/components/QuickCapture";
import { Toaster } from "@/components/ui/misc";
import { TooltipProvider } from "@/components/ui/overlays";
import { Spinner } from "@/components/ui/button";
import { Dashboard } from "@/pages/Dashboard";
import { Browse } from "@/pages/Browse";
import { EditorPage } from "@/pages/Editor";
import { SettingsPage } from "@/pages/Settings";
import { TasksPage } from "@/pages/Tasks";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

export function App() {
  const { init, ready, booting, bootError, nav } = useApp();
  // Re-render the whole tree when the interface language changes (t() reads module state).
  const language = useApp((s) => s.settings.language ?? "en");
  const rtl = language === "fa" || language === "ar";
  const location = useLocation();
  const navigate = useNavigate();
  const initialized = React.useRef(false);

  React.useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    void init();
  }, [init]);

  // Deep links win on first paint; afterwards the store drives the URL.
  const routedFromUrl = React.useRef(false);
  React.useEffect(() => {
    if (!ready || routedFromUrl.current) return;
    routedFromUrl.current = true;
    const path = window.location.hash.replace(/^#/, "");
    const m = path.match(/^\/idea\/(.+)$/);
    if (m) void useApp.getState().openIdea(m[1]);
    else if (path.startsWith("/settings"))
      void useApp.getState().navigate({ view: "settings" }, { replace: true });
    else if (path.startsWith("/browse"))
      void useApp.getState().navigate({ view: "browse" }, { replace: true });
    else if (path.startsWith("/tasks"))
      void useApp.getState().navigate({ view: "tasks" }, { replace: true });
  }, [ready]);

  // Navigation is driven by the store; the URL mirrors it.
  React.useEffect(() => {
    if (!ready || !routedFromUrl.current) return;
    const want = nav.ideaId
      ? `/idea/${nav.ideaId}`
      : nav.view === "dashboard"
        ? "/"
        : nav.view === "settings"
          ? "/settings"
          : nav.view === "tasks"
            ? "/tasks"
            : "/browse";
    if (location.pathname !== want) navigate(want, { replace: true });
  }, [nav.ideaId, nav.view, location.pathname, navigate, ready]);

  // Browser back/forward → store.
  React.useEffect(() => {
    if (!ready) return;
    const m = location.pathname.match(/^\/idea\/(.+)$/);
    if (m) {
      if (nav.ideaId !== m[1]) void useApp.getState().openIdea(m[1]);
      return;
    }
    if (nav.ideaId) void useApp.getState().openIdea(null);
    if (location.pathname === "/tasks" && nav.view !== "tasks") {
      void useApp.getState().navigate({ view: "tasks" }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, ready]);

  // Global keyboard shortcuts.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useApp.getState().setCommandOpen(true);
        return;
      }
      if (mod && e.shiftKey && e.code === "Space") {
        e.preventDefault();
        useApp.getState().setQuickCapture(true);
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void (async () => {
          const idea = await useApp.getState().createIdea({ title: "Untitled idea" });
          if (idea) {
            navigate(`/idea/${idea.id}`);
            void useApp.getState().openIdea(idea.id);
          }
        })();
        return;
      }
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        useApp.getState().toggleSidebar();
        return;
      }
      if (mod && e.key === ",") {
        e.preventDefault();
        navigate("/settings");
        return;
      }
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("ideavault:save"));
        return;
      }
      if (e.key === "Escape" && !typing) {
        useApp.getState().select([]);
      }
      if (e.altKey && e.key === "ArrowLeft" && !typing) {
        e.preventDefault();
        navigate(-1);
      }
      if (e.key === "F1") {
        e.preventDefault();
        useApp.getState().setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  // React to vault changes coming from the backend (e.g. capture window saved an idea).
  React.useEffect(() => {
    let off: (() => void) | undefined;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const un = await listen("vault:changed", () => {
          void useApp.getState().refreshMeta();
          void useApp.getState().refreshList();
          const current = useApp.getState().idea;
          if (current && useApp.getState().nav.ideaId === current.id) {
            void useApp.getState().reloadIdea();
          }
        });
        off = un;
      } catch {
        /* not running in Tauri */
      }
    })();
    return () => off?.();
  }, []);

  // Prevent the webview from navigating away when files are dropped.
  React.useEffect(() => {
    const stop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  if (booting) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-background">
        <Spinner className="h-6 w-6 text-primary" />
        <p className="text-[12px] text-muted-foreground">Opening your vault…</p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <h1 className="text-[16px] font-semibold">{t("IdeaVault could not open its vault")}</h1>
        <p className="max-w-md text-[12.5px] text-muted-foreground">{bootError}</p>
        <button
          onClick={() => void api.vaultPickDirectory().then(async (p) => {
            if (!p) return;
            await api.vaultSwitch(p);
            await useApp.getState().init();
          })}
          className="mt-2 rounded-lg bg-primary px-3.5 py-2 text-[13px] font-medium text-primary-foreground"
        >
          Choose a vault folder…
        </button>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={350} skipDelayDuration={200}>
      <div
        className="flex h-full w-full overflow-hidden bg-background"
        dir={rtl ? "rtl" : "ltr"}
        data-language={language}
      >
        <Sidebar />
        <main className="flex min-w-0 flex-1">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/idea/:id" element={<EditorPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </main>
        <CommandPalette />
        <QuickCapture />
        <Toaster />
      </div>
    </TooltipProvider>
  );
}
