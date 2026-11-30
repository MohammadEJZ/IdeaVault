import * as React from "react";
import {
  ArrowRight,
  Zap,
  Clock3,
  FileText,
  FolderClosed,
  Hash,
  Kanban,
  Search,
  Star,
  Settings2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { cn, detectDirection, relativeTime } from "@/lib/utils";
import type { IdeaSummary } from "@/lib/types";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Kbd, StatusBadge, TagChip } from "@/components/ui/misc";
import { t } from "@/lib/i18n";

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
  group: string;
}

export function CommandPalette() {
  const { commandOpen, setCommandOpen, navigate, folders, tags, updateSettings, settings } = useApp();
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const [results, setResults] = React.useState<IdeaSummary[]>([]);
  const [searching, setSearching] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (commandOpen) {
      setQuery("");
      setResults([]);
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [commandOpen]);

  React.useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.search(query.trim(), 12);
        if (!cancelled) setResults(res.items);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const close = () => setCommandOpen(false);

  const commands: Command[] = React.useMemo(() => {
    const base: Command[] = [
      {
        id: "new-idea",
        label: "New idea",
        hint: "Ctrl N",
        icon: <FileText className="h-3.5 w-3.5" />,
        group: "Actions",
        run: async () => {
          const idea = await useApp.getState().createIdea({ title: "Untitled idea" });
          if (idea) void useApp.getState().openIdea(idea.id);
          close();
        },
      },
      {
        id: "quick-capture",
        label: "Quick capture",
        hint: "Ctrl⇧Space",
        icon: <Zap className="h-3.5 w-3.5" />,
        group: "Actions",
        run: () => {
          useApp.getState().setQuickCapture(true);
          close();
        },
      },
      {
        id: "dashboard",
        label: "Go to dashboard",
        icon: <Clock3 className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "dashboard", scope: "all" });
          close();
        },
      },
      {
        id: "all",
        label: "All ideas",
        icon: <Hash className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "browse", scope: "all", folderId: null, tagId: null });
          close();
        },
      },
      {
        id: "inbox",
        label: "Inbox",
        icon: <Hash className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "browse", scope: "inbox" });
          close();
        },
      },
      {
        id: "favorites",
        label: "Favorites",
        icon: <Star className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "browse", scope: "favorites" });
          close();
        },
      },
      {
        id: "theme",
        label: `Switch to ${settings.theme === "dark" ? "light" : "dark"} theme`,
        icon: <Star className="h-3.5 w-3.5" />,
        group: "Actions",
        run: () => {
          void updateSettings({ theme: settings.theme === "dark" ? "light" : "dark" });
          close();
        },
      },
      {
        id: "tasks",
        label: "Open tasks",
        hint: "",
        icon: <Kanban className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "tasks" });
          close();
        },
      },
      {
        id: "settings",
        label: "Open settings",
        hint: "Ctrl ,",
        icon: <Zap className="h-3.5 w-3.5" />,
        group: "Navigate",
        run: () => {
          void navigate({ view: "settings" });
          close();
        },
      },
      {
        id: "backup",
        label: "Create a vault backup",
        icon: <FolderClosed className="h-3.5 w-3.5" />,
        group: "Actions",
        run: async () => {
          try {
            const b = await api.backupCreate("manual");
            useApp.getState().toast({ title: "Backup created", description: b.name, variant: "success" });
          } catch (e) {
            useApp.getState().toast({ title: "Backup failed", description: String(e), variant: "error" });
          }
          close();
        },
      },
    ];
    const folderCmds: Command[] = folders.slice(0, 20).map((f) => ({
      id: `folder-${f.id}`,
      label: f.path || f.name,
      icon: <FolderClosed className="h-3.5 w-3.5" />,
      group: "Folders",
      run: () => {
        void navigate({ view: "browse", scope: "all", folderId: f.id, tagId: null });
        close();
      },
    }));
    const tagCmds: Command[] = tags.slice(0, 12).map((t) => ({
      id: `tag-${t.id}`,
      label: `#${t.name}`,
      icon: <Hash className="h-3.5 w-3.5" />,
      group: "Tags",
      run: () => {
        void navigate({ view: "tag", tagId: t.id, scope: "all" });
        close();
      },
    }));
    return [...base, ...folderCmds, ...tagCmds];
  }, [folders, tags, navigate, settings.theme, settings.startupPage, updateSettings]);

  const q = query.trim().toLowerCase();
  const matchedCommands = q
    ? commands.filter((c) => c.label.toLowerCase().includes(q)).slice(0, 6)
    : commands.filter((c) => ["new-idea", "quick-capture", "dashboard", "all", "settings"].includes(c.id));

  const flat = [
    ...(results.length
      ? results.map((r) => ({ kind: "idea" as const, idea: r }))
      : []),
    ...matchedCommands.map((c) => ({ kind: "command" as const, command: c })),
  ];

  React.useEffect(() => {
    setActive(0);
  }, [query, results.length]);

  const run = (index: number) => {
    const item = flat[index];
    if (!item) return;
    if (item.kind === "idea") {
      close();
      void useApp.getState().openIdea(item.idea.id);
    } else {
      item.command.run();
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(active);
    } else if (e.key === "Escape") {
      close();
    }
  };

  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!commandOpen) return null;

  let counter = -1;
  return (
    <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
      <DialogContent
        showClose={false}
        className="top-[18%] max-w-[620px] translate-y-0 overflow-hidden p-0"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className={cn("h-4 w-4 text-muted-foreground", searching && "animate-pulse")} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search your vault, or type a command…")}
            className="flex-1 border-0 bg-transparent text-[13.5px] text-foreground outline-none placeholder:text-muted-foreground/60"
          />
          <Kbd>{t("Esc")}</Kbd>
        </div>
        <div ref={listRef} className="max-h-[54vh] overflow-y-auto p-1.5">
          {flat.length === 0 ? (
            <p className="px-3 py-8 text-center text-[12px] text-muted-foreground">
              {t("No results. Try a different word — Persian and English both work.")}</p>
          ) : (
            <>
              {results.length ? (
                <GroupLabel>{t("Ideas")}</GroupLabel>
              ) : null}
              {flat.map((item, i) => {
                counter += 1;
                const isFirstCommand = item.kind === "command" && (i === 0 || flat[i - 1].kind === "idea");
                const selected = i === active;
                return (
                  <React.Fragment key={item.kind === "idea" ? item.idea.id : item.command.id}>
                    {isFirstCommand ? <GroupLabel>{t("Commands")}</GroupLabel> : null}
                    <button
                      data-index={i}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => run(i)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                        selected ? "bg-accent" : "hover:bg-accent/60"
                      )}
                    >
                      <span className="text-muted-foreground">
                        {item.kind === "idea" ? <FileText className="h-3.5 w-3.5" /> : item.command.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          dir={item.kind === "idea" ? detectDirection(item.idea.title) : undefined}
                          className="block truncate text-[12.5px] font-medium text-foreground"
                        >
                          {item.kind === "idea" ? item.idea.title : item.command.label}
                        </span>
                        {item.kind === "idea" ? (
                          <span className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                            <span className="truncate">{item.idea.folderPath || "Top level"}</span>
                            <span>·</span>
                            <span className="shrink-0">{relativeTime(item.idea.updatedAt)}</span>
                          </span>
                        ) : null}
                      </span>
                      {item.kind === "idea" ? (
                        <StatusBadge status={item.idea.status} />
                      ) : item.command.hint ? (
                        <span className="shrink-0 text-[10px] text-muted-foreground">{item.command.hint}</span>
                      ) : (
                        <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-2">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> {t("navigate")}<Kbd>↵</Kbd> {t("open")}</span>
          <span className="flex items-center gap-1.5">
            <TagChip name="Persian & English search" size="sm" />
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </div>
  );
}
