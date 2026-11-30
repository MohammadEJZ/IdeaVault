import * as React from "react";
import {
  Kanban,
  Archive,
  ChevronDown,
  ChevronRight,
  Clock3,
  FolderClosed,
  FolderPlus,
  Github,
  Inbox,
  LayoutDashboard,
  Layers,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Settings,
  Star,
  Tag as TagIcon,
  Trash2,
  Palette,
  FolderInput,
  HardDrive,
} from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { useApp } from "@/store/useApp";
import type { Folder } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { Badge } from "@/components/ui/misc";
import { FolderDialog, ConfirmDialog } from "@/components/dialogs";
import { FOLDER_COLORS } from "@/components/layout/colors";
import markSvg from "@/assets/mark.svg?raw";
import { t } from "@/lib/i18n";

export function Sidebar() {
  const {
    nav,
    counts,
    taskCounts,
    folders,
    tags,
    settings,
    sidebarCollapsed,
    toggleSidebar,
    navigate,
  } = useApp();
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [folderDialog, setFolderDialog] = React.useState<{ open: boolean; parentId: string | null; folder?: Folder }>({
    open: false,
    parentId: null,
  });
  const [deleteFolder, setDeleteFolder] = React.useState<Folder | null>(null);
  const [dragOver, setDragOver] = React.useState<string | null>(null);
  const [showTags, setShowTags] = React.useState(true);

  React.useEffect(() => {
    // Expand ancestors of the active folder.
    if (nav.folderId) {
      const byId = new Map(folders.map((f) => [f.id, f]));
      const next = new Set(expanded);
      let cur = byId.get(nav.folderId);
      let guard = 0;
      while (cur && guard++ < 32) {
        if (cur.parentId) next.add(cur.parentId);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
      setExpanded(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.folderId, folders.length]);

  const go = (patch: Parameters<typeof navigate>[0]) => void navigate(patch);

  const onDropOnFolder = async (e: React.DragEvent, folderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(null);
    const raw = e.dataTransfer.getData("application/ideavault-ideas");
    if (!raw) return;
    try {
      const ids: string[] = JSON.parse(raw);
      await api.moveIdeas(ids, folderId);
      await Promise.all([useApp.getState().refreshList(), useApp.getState().refreshMeta()]);
      useApp.getState().toast({ title: `Moved ${ids.length} idea${ids.length === 1 ? "" : "s"}` });
    } catch (err) {
      useApp.getState().toast({ title: "Move failed", description: errorMessage(err), variant: "error" });
    }
  };

  if (sidebarCollapsed) {
    return (
      <aside
        data-slot="sidebar"
        className="flex w-[62px] shrink-0 flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar py-3"
      >
        <Tooltip label={t("Expand sidebar")} side="right">
          <button onClick={toggleSidebar} className="mb-2 rounded-lg p-2 text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground">
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </Tooltip>
        <MiniNav />
      </aside>
    );
  }

  const roots = folders.filter((f) => !f.parentId);

  return (
    <aside
      data-slot="sidebar"
      className="flex w-[248px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-3.5 pb-3 pt-3.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: markSvg }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold leading-tight tracking-[-0.01em]">
            {t("IdeaVault")}</div>
          <div className="truncate text-[10px] font-medium text-sidebar-muted">
            {t("Capture ideas. Build possibilities.")}</div>
        </div>
        <Tooltip label={t("Collapse sidebar")} shortcut="Ctrl B" side="right">
          <button
            onClick={toggleSidebar}
            className="rounded-md p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      </div>

      <div className="mx-3 mb-2.5">
        <button
          onClick={() => useApp.getState().setQuickCapture(true)}
          className="group flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-2 text-left text-[12px] font-medium text-sidebar-foreground/90 transition-colors hover:border-white/20 hover:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5 text-primary" />
          {t("Quick capture")}<span className="ml-auto rounded border border-white/10 bg-white/5 px-1 py-px text-[9.5px] font-semibold text-sidebar-muted">
            {t("Ctrl⇧Space")}</span>
        </button>
      </div>

      <nav className="scrollbar-none flex-1 overflow-y-auto px-2 pb-2">
        <div className="space-y-0.5">
          <NavItem
            icon={<LayoutDashboard className="h-3.5 w-3.5" />}
            label={t("Dashboard")}
            active={nav.view === "dashboard"}
            onClick={() => go({ view: "dashboard", scope: "all" })}
          />
          <NavItem
            icon={<Layers className="h-3.5 w-3.5" />}
            label={t("All Ideas")}
            count={counts.all}
            active={nav.view === "browse" && nav.scope === "all" && !nav.folderId}
            onClick={() => go({ view: "browse", scope: "all", folderId: null, tagId: null })}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver("all");
            }}
            dragActive={dragOver === "all"}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => onDropOnFolder(e, null)}
          />
          <NavItem
            icon={<Inbox className="h-3.5 w-3.5" />}
            label={t("Inbox")}
            count={counts.inbox}
            active={nav.view === "browse" && nav.scope === "inbox"}
            onClick={() => go({ view: "browse", scope: "inbox", folderId: null, tagId: null })}
          />
          <NavItem
            icon={<Star className="h-3.5 w-3.5" />}
            label={t("Favorites")}
            count={counts.favorites}
            active={nav.view === "browse" && nav.scope === "favorites"}
            onClick={() => go({ view: "browse", scope: "favorites", folderId: null, tagId: null })}
          />
          <NavItem
            icon={<Clock3 className="h-3.5 w-3.5" />}
            label={t("Recently updated")}
            active={nav.view === "browse" && nav.scope === "recent"}
            onClick={() => go({ view: "browse", scope: "recent", folderId: null, tagId: null })}
          />
          <NavItem
            icon={<Kanban className="h-3.5 w-3.5" />}
            label={t("Tasks")}
            count={taskCounts.open}
            active={nav.view === "tasks"}
            onClick={() => go({ view: "tasks" })}
          />
          <NavItem
            icon={<Archive className="h-3.5 w-3.5" />}
            label={t("Archived")}
            count={counts.archived}
            active={nav.view === "browse" && nav.scope === "archived"}
            onClick={() => go({ view: "browse", scope: "archived", folderId: null, tagId: null })}
          />
          {counts.trashed > 0 ? (
            <NavItem
              icon={<Trash2 className="h-3.5 w-3.5" />}
              label={t("Trash")}
              count={counts.trashed}
              active={nav.view === "browse" && nav.scope === "trashed"}
              onClick={() => go({ view: "browse", scope: "trashed", folderId: null, tagId: null })}
            />
          ) : null}
        </div>

        {/* Folders */}
        <div className="mt-5 flex items-center justify-between px-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">
            {t("Folders")}</span>
          <Tooltip label={t("New folder")} side="right">
            <button
              onClick={() => setFolderDialog({ open: true, parentId: null })}
              className="rounded p-1 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
        <div className="mt-1 space-y-px">
          {roots.length === 0 ? (
            <button
              onClick={() => setFolderDialog({ open: true, parentId: null })}
              className="mx-2 mt-1 w-[calc(100%-1rem)] rounded-lg border border-dashed border-white/12 px-2.5 py-2 text-left text-[11.5px] text-sidebar-muted transition-colors hover:border-white/25 hover:text-sidebar-foreground"
            >
              {t("Create your first folder")}</button>
          ) : (
            roots.map((f) => (
              <FolderNode
                key={f.id}
                folder={f}
                depth={0}
                all={folders}
                expanded={expanded}
                setExpanded={setExpanded}
                activeId={nav.folderId}
                onSelect={(id) => go({ view: "browse", scope: "all", folderId: id, tagId: null })}
                onCreateChild={(parentId) => setFolderDialog({ open: true, parentId })}
                onEdit={(folder) => setFolderDialog({ open: true, parentId: folder.parentId, folder })}
                onDelete={(folder) => setDeleteFolder(folder)}
                onDropIdea={onDropOnFolder}
                dragOver={dragOver}
                setDragOver={setDragOver}
              />
            ))
          )}
        </div>

        {/* Tags */}
        {tags.length > 0 ? (
          <>
            <button
              onClick={() => setShowTags((v) => !v)}
              className="mt-5 flex w-full items-center gap-2 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted hover:text-sidebar-foreground"
            >
              {showTags ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              {t("Tags")}</button>
            {showTags ? (
              <div className="mt-1 space-y-px">
                {tags.slice(0, 14).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => go({ view: "tag", scope: "all", tagId: t.id, folderId: null })}
                    data-active={nav.view === "tag" && nav.tagId === t.id}
                    className="sidebar-item group"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: t.color || "#64748B" }}
                    />
                    <span className="truncate">{t.name}</span>
                    <span className="ml-auto text-[10px] text-sidebar-muted">{t.count}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </nav>

      <SidebarFooter />

      <FolderDialog
        open={folderDialog.open}
        onOpenChange={(open) => setFolderDialog((s) => ({ ...s, open }))}
        parentId={folderDialog.parentId}
        folder={folderDialog.folder}
      />
      {deleteFolder ? (
        <DeleteFolderDialog folder={deleteFolder} onClose={() => setDeleteFolder(null)} />
      ) : null}
    </aside>
  );
}

function NavItem({
  icon,
  label,
  count,
  active,
  onClick,
  onDragOver,
  onDrop,
  onDragLeave,
  dragActive,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onDragLeave?: () => void;
  dragActive?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      data-active={active}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragLeave={onDragLeave}
      className={cn("sidebar-item", dragActive && "ring-1 ring-primary/70")}
    >
      <span className="text-sidebar-muted">{icon}</span>
      <span className="truncate">{label}</span>
      {count !== undefined && count > 0 ? (
        <span className="ml-auto text-[10px] tabular-nums text-sidebar-muted">{count}</span>
      ) : null}
    </button>
  );
}

function MiniNav() {
  const { nav, navigate } = useApp();
  const items = [
    { icon: <LayoutDashboard className="h-4 w-4" />, label: "Dashboard", patch: { view: "dashboard" as const, scope: "all" } },
    { icon: <Layers className="h-4 w-4" />, label: "All ideas", patch: { view: "browse" as const, scope: "all", folderId: null } },
    { icon: <Inbox className="h-4 w-4" />, label: "Inbox", patch: { view: "browse" as const, scope: "inbox", folderId: null } },
    { icon: <Star className="h-4 w-4" />, label: "Favorites", patch: { view: "browse" as const, scope: "favorites", folderId: null } },
    { icon: <Archive className="h-4 w-4" />, label: "Archived", patch: { view: "browse" as const, scope: "archived", folderId: null } },
    { icon: <Kanban className="h-4 w-4" />, label: "Tasks", patch: { view: "tasks" as const } },
  ];
  return (
    <>
      {items.map((it) => (
        <Tooltip key={it.label} label={it.label} side="right">
          <button
            onClick={() => void navigate(it.patch)}
            className={cn(
              "rounded-lg p-2 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground",
              nav.view === it.patch.view && (it.patch as { scope?: string }).scope === nav.scope && "bg-sidebar-active text-sidebar-foreground"
            )}
          >
            {it.icon}
          </button>
        </Tooltip>
      ))}
      <div className="mt-auto flex flex-col gap-1">
        <Tooltip label={t("Settings")} side="right">
          <button
            onClick={() => void navigate({ view: "settings" })}
            className="rounded-lg p-2 text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground"
          >
            <Settings className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>
    </>
  );
}

function FolderNode({
  folder,
  depth,
  all,
  expanded,
  setExpanded,
  activeId,
  onSelect,
  onCreateChild,
  onEdit,
  onDelete,
  onDropIdea,
  dragOver,
  setDragOver,
}: {
  folder: Folder;
  depth: number;
  all: Folder[];
  expanded: Set<string>;
  setExpanded: (s: Set<string>) => void;
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreateChild: (parentId: string) => void;
  onEdit: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
  onDropIdea: (e: React.DragEvent, folderId: string) => void;
  dragOver: string | null;
  setDragOver: (v: string | null) => void;
}) {
  const children = all.filter((f) => f.parentId === folder.id);
  const isOpen = expanded.has(folder.id);
  const isActive = activeId === folder.id;

  const toggle = () => {
    const next = new Set(expanded);
    if (next.has(folder.id)) next.delete(folder.id);
    else next.add(folder.id);
    setExpanded(next);
  };

  const onDrop = (e: React.DragEvent) => {
    // Dropping a folder onto a folder re-parents it.
    const folderDrag = e.dataTransfer.getData("application/ideavault-folder");
    if (folderDrag) {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(null);
      const sourceId = JSON.parse(folderDrag) as string;
      if (sourceId === folder.id) return;
      api
        .updateFolder({ id: sourceId, parentId: folder.id })
        .then(async () => {
          await useApp.getState().refreshMeta();
          await useApp.getState().refreshList();
        })
        .catch((err) =>
          useApp.getState().toast({ title: "Cannot move folder", description: errorMessage(err), variant: "error" })
        );
      return;
    }
    onDropIdea(e, folder.id);
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div>
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/ideavault-folder", JSON.stringify(folder.id));
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(folder.id);
            }}
            onDragLeave={() => setDragOver(null)}
            onDrop={onDrop}
            className={cn(
              "sidebar-item group",
              dragOver === folder.id && "ring-1 ring-primary/70"
            )}
            data-active={isActive}
            style={{ paddingLeft: 10 + depth * 12 }}
            onClick={() => onSelect(folder.id)}
          >
            {children.length > 0 ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                className="absolute left-1 text-sidebar-muted hover:text-sidebar-foreground"
                style={{ left: depth * 12 + 1 }}
                aria-label={isOpen ? "Collapse" : "Expand"}
              >
                {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
            ) : null}
            <FolderClosed
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: folder.color || undefined }}
            />
            <span className="truncate">{folder.name}</span>
            {folder.totalCount > 0 ? (
              <span className="ml-auto text-[10px] tabular-nums text-sidebar-muted">
                {folder.totalCount}
              </span>
            ) : null}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCreateChild(folder.id);
              }}
              className="absolute right-1.5 hidden rounded p-1 text-sidebar-muted hover:bg-white/10 hover:text-sidebar-foreground group-hover:block"
              aria-label={t("New subfolder")}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
          {isOpen
            ? children.map((c) => (
                <FolderNode
                  key={c.id}
                  folder={c}
                  depth={depth + 1}
                  all={all}
                  expanded={expanded}
                  setExpanded={setExpanded}
                  activeId={activeId}
                  onSelect={onSelect}
                  onCreateChild={onCreateChild}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onDropIdea={onDropIdea}
                  dragOver={dragOver}
                  setDragOver={setDragOver}
                />
              ))
            : null}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => onCreateChild(folder.id)}>
          <FolderPlus /> {t("New subfolder")}</ContextMenuItem>
        <ContextMenuItem onSelect={() => onEdit(folder)}>
          <Pencil /> {t("Rename")}</ContextMenuItem>
        <ContextMenuItem onSelect={() => void api.copyText(folder.path).then(() => useApp.getState().toast({ title: "Folder path copied" }))}>
          <TagIcon /> {t("Copy path")}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => void api.updateFolder({ id: folder.id, clearParent: true }).then(() => useApp.getState().refreshMeta())}>
          <FolderInput /> {t("Move to top level")}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem destructive onSelect={() => onDelete(folder)}>
          <Trash2 /> {t("Delete folder")}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function DeleteFolderDialog({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const [mode, setMode] = React.useState<"keep" | "move" | "unsorted">("keep");
  const [target, setTarget] = React.useState<string>("");
  const [busy, setBusy] = React.useState(false);
  const { folders, refreshMeta, refreshList, toast } = useApp();
  const others = folders.filter((f) => f.id !== folder.id);

  const submit = async () => {
    setBusy(true);
    try {
      await api.deleteFolder(folder.id, mode === "move" && target ? target : null);
      await Promise.all([refreshMeta(), refreshList()]);
      toast({
        title: "Folder deleted",
        description:
          mode === "keep"
            ? "Its ideas were kept and moved to the top level."
            : mode === "move"
              ? "Its ideas were moved to the selected folder."
              : "Its ideas are now unsorted.",
      });
      onClose();
    } catch (e) {
      toast({ title: "Could not delete folder", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Delete “${folder.name}”?`}
      description={`This folder contains ${folder.totalCount} idea${folder.totalCount === 1 ? "" : "s"} (including subfolders). Choose what happens to them — nothing is deleted unless you say so.`}
      confirmLabel={t("Delete folder")}
      destructive
      busy={busy}
      onConfirm={submit}
    >
      <div className="mt-3 space-y-2">
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5 hover:bg-surface-muted">
          <input type="radio" checked={mode === "keep"} onChange={() => setMode("keep")} className="mt-0.5 accent-primary" />
          <span className="text-[12.5px]">
            <span className="font-medium">{t("Keep the ideas")}</span>
            <span className="block text-muted-foreground">{t("Move them to the top level of the vault.")}</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5 hover:bg-surface-muted">
          <input type="radio" checked={mode === "move"} onChange={() => setMode("move")} className="mt-0.5 accent-primary" />
          <span className="text-[12.5px]">
            <span className="font-medium">{t("Move them to another folder")}</span>
            <span className="block text-muted-foreground">{t("Pick a destination below.")}</span>
          </span>
        </label>
        {mode === "move" ? (
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-8.5 w-full rounded-lg border border-input bg-surface px-2.5 text-[12.5px]"
          >
            <option value="">Choose a folder…</option>
            {others.map((f) => (
              <option key={f.id} value={f.id}>
                {f.path || f.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

function SidebarFooter() {
  const { settings, navigate, boot } = useApp();
  const [size, setSize] = React.useState<string>("");
  const [git, setGit] = React.useState<{ clean: boolean; initialized: boolean } | null>(null);

  React.useEffect(() => {
    api
      .vaultInfo()
      .then((v) => setSize(formatBytes(v.totalSize)))
      .catch(() => undefined);
    api
      .gitStatus()
      .then((s) => setGit({ clean: s.clean, initialized: s.initialized }))
      .catch(() => undefined);
  }, [settings.githubLastSync, settings.vaultPath]);

  return (
    <div className="border-t border-sidebar-border p-2">
      <button onClick={() => void navigate({ view: "settings" })} className="sidebar-item">
        <Settings className="h-3.5 w-3.5 text-sidebar-muted" />
        {t("Settings")}<span className="ml-auto text-[10px] text-sidebar-muted">{t("v")}{boot?.appVersion ?? "1.0.0"}</span>
      </button>
      <div className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[10.5px] text-sidebar-muted">
        <Github className="h-3 w-3 shrink-0" />
        <span className="truncate">
          {settings.githubConnected ? `${settings.githubOwner}/${settings.githubRepo}` : t("GitHub not connected")}
        </span>
        {settings.githubConnected && git ? (
          <Badge variant={git.clean ? "success" : "amber"} className="ml-auto shrink-0">
            {git.clean ? "Synced" : "Changed"}
          </Badge>
        ) : null}
      </div>
      <div className="flex items-center gap-2 px-2.5 pb-1 text-[10px] text-sidebar-muted">
        <HardDrive className="h-3 w-3 shrink-0" />
        <span className="truncate">{size || "—"} {t("in vault")}</span>
      </div>
    </div>
  );
}

