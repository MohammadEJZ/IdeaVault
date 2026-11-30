import * as React from "react";
import {
  ArrowDownUp,
  ArrowUpRight,
  CheckSquare,
  FileOutput,
  FolderInput,
  LayoutGrid,
  List,
  Images,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/inputs";
import { IdeaCard } from "@/components/ideas/IdeaCard";
import { GalleryCard } from "@/components/ideas/GalleryCard";
import { EmptyState, Kbd, Skeleton } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { NewIdeaDialog } from "@/components/dialogs";
import { ReportDialog } from "@/components/ReportDialog";
import { STATUSES } from "@/lib/types";
import { t, tn } from "@/lib/i18n";

const SCOPE_TITLES: Record<string, { title: string; subtitle: string }> = {
  all: { title: "All ideas", subtitle: "Everything in your vault" },
  inbox: { title: "Inbox", subtitle: "Fresh captures waiting to be sorted" },
  favorites: { title: "Favorites", subtitle: "Ideas you starred" },
  recent: { title: "Recently updated", subtitle: "Changed in the last two weeks" },
  archived: { title: "Archived", subtitle: "Ideas set aside" },
  trashed: { title: "Trash", subtitle: "Deleted ideas you can still restore" },
};

export function Browse() {
  const {
    nav,
    list,
    listLoading,
    query,
    setQuery,
    folders,
    tags,
    settings,
    updateSettings,
    selectedIds,
    select,
    refreshList,
    refreshMeta,
    toast,
    searchTerm,
    setSearchTerm,
    openIdea,
  } = useApp();
  const [newIdeaOpen, setNewIdeaOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [localSearch, setLocalSearch] = React.useState("");

  const folder = folders.find((f) => f.id === nav.folderId);
  const tag = tags.find((t) => t.id === nav.tagId);
  const meta = SCOPE_TITLES[nav.scope] ?? SCOPE_TITLES.all;
  const title = folder ? folder.name : nav.view === "tag" && tag ? `#${tag.name}` : t(meta.title);
  const subtitle = folder
    ? folder.path || t("Folder")
    : nav.view === "tag" && tag
      ? tn("{n} idea tagged “{name}”", "{n} ideas tagged “{name}”", tag.count, { name: tag.name })
      : t(meta.subtitle);

  const view = settings.defaultView;

  const applySearch = React.useMemo(
    () =>
      (() => {
        let t: ReturnType<typeof setTimeout>;
        return (v: string) => {
          setLocalSearch(v);
          setSearchTerm(v);
          clearTimeout(t);
          t = setTimeout(() => {
            const s = useApp.getState();
            if (v.trim()) {
              s.navigate({ view: "search", scope: s.nav.scope }, { replace: true }).then(() => s.refreshList());
            } else {
              s.navigate({ view: "browse" }, { replace: true }).then(() => s.refreshList());
            }
          }, 220);
        };
      })(),
    [setSearchTerm]
  );

  const { items, total } = list;

  const bulk = {
    async move(folderId: string | null) {
      try {
        await api.moveIdeas(selectedIds, folderId);
        select([]);
        await Promise.all([refreshList(), refreshMeta()]);
        openIdea(null);
        toast({ title: "Ideas moved", variant: "success" });
      } catch (e) {
        toast({ title: "Move failed", description: errorMessage(e), variant: "error" });
      }
    },
    async archive() {
      for (const id of selectedIds) await api.updateIdea(id, { archived: true });
      select([]);
      await Promise.all([refreshList(), refreshMeta()]);
      toast({ title: `${selectedIds.length} ideas archived` });
    },
    async favorite() {
      for (const id of selectedIds) await api.updateIdea(id, { favorite: true });
      select([]);
      await refreshList();
    },
    async remove() {
      for (const id of selectedIds) await api.deleteIdea(id);
      select([]);
      await Promise.all([refreshList(), refreshMeta()]);
      toast({ title: `${selectedIds.length} ideas moved to trash` });
    },
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border bg-background/80 px-6 pb-3 pt-4 backdrop-blur">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-[19px] font-semibold tracking-[-0.02em] text-foreground">{title}</h1>
            <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
              {subtitle}
              {total > 0 ? <span className="text-muted-foreground/60"> · {total} {t("shown")}</span> : null}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setReportOpen(true)} className="hidden sm:inline-flex">
              <FileOutput className="h-3.5 w-3.5" /> {t("Export")}</Button>
            <Button variant="outline" size="sm" onClick={() => void refreshList()} className="hidden sm:inline-flex">
              {t("Refresh")}</Button>
            <Button size="sm" onClick={() => setNewIdeaOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> {t("New idea")}</Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={localSearch}
              onChange={(e) => applySearch(e.target.value)}
              placeholder={t("Search titles, content, tags…")}
              className="h-8 pl-8 pr-8 text-[12.5px]"
            />
            {localSearch ? (
              <button
                onClick={() => applySearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent"
                aria-label={t("Clear search")}
              >
                <X className="h-3 w-3" />
              </button>
            ) : (
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
                <Kbd>{t("Ctrl K")}</Kbd>
              </span>
            )}
          </div>

          <SortMenu sort={query.sort ?? "updated"} desc={!!query.desc} onChange={(sort, desc) => void setQuery({ sort, desc })} />
          <FiltersPopover />
          <div className="flex items-center rounded-lg border border-border bg-surface p-0.5">
            <Tooltip label={t("Grid view")}>
              <button
                onClick={() => void updateSettings({ defaultView: "grid" })}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === "grid" ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
                aria-label={t("Grid view")}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <Tooltip label={t("Gallery view")}>
              <button
                onClick={() => void updateSettings({ defaultView: "gallery" })}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === "gallery" ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
                aria-label="Gallery view"
              >
                <Images className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <Tooltip label={t("List view")}>
              <button
                onClick={() => void updateSettings({ defaultView: "list" })}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === "list" ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
                aria-label={t("List view")}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {selectedIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/25 bg-primary-soft/60 px-2.5 py-1.5 animate-fade-in">
            <CheckSquare className="h-3.5 w-3.5 text-primary" />
            <span className="text-[12px] font-medium text-foreground">{selectedIds.length} {t("selected")}</span>
            <div className="ml-1 flex items-center gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="xs" variant="outline">
                    <FolderInput className="h-3 w-3" /> {t("Move")}</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>{t("Move to")}</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => void bulk.move(null)}>{t("Top level")}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {folders.map((f) => (
                    <DropdownMenuItem key={f.id} onSelect={() => void bulk.move(f.id)}>
                      {f.path || f.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="xs" variant="outline" onClick={() => void bulk.favorite()}>
                <Star className="h-3 w-3" /> {t("Favorite")}</Button>
              <Button size="xs" variant="outline" onClick={() => void bulk.archive()}>
                {t("Archive")}</Button>
              <Button size="xs" variant="destructive-ghost" onClick={() => void bulk.remove()}>
                <Trash2 className="h-3 w-3" /> {t("Trash")}</Button>
            </div>
            <Button size="xs" variant="ghost" className="ml-auto" onClick={() => select([])}>
              {t("Clear")}</Button>
          </div>
        ) : null}
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {listLoading ? (
          <div className={cn("grid gap-3", view === "grid" ? "grid-cols-[repeat(auto-fill,minmax(240px,1fr))]" : "grid-cols-1")}>
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className={view === "grid" ? "h-[132px]" : "h-[58px]"} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title={nav.view === "search" || searchTerm ? "No ideas match that search" : "Nothing here yet"}
            description={
              nav.view === "search" || searchTerm
                ? "Try fewer words, or search in Persian and English at the same time — both work."
                : nav.view === "browse" && nav.scope === "inbox"
                  ? "Capture an idea with Ctrl + Shift + Space and it will land here."
                  : "Create an idea, or drop Markdown files into your vault and import them."
            }
            action={
              <div className="flex gap-2">
                <Button onClick={() => setNewIdeaOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> {t("New idea")}</Button>
                {nav.view === "search" || searchTerm ? null : (
                  <Button variant="outline" onClick={() => useApp.getState().setQuickCapture(true)}>
                    {t("Quick capture")}</Button>
                )}
              </div>
            }
          />
        ) : view === "gallery" ? (
            <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
              {items.map((idea) => (
                <GalleryCard key={idea.id} idea={idea} onOpen={() => void openIdea(idea.id)} />
              ))}
            </div>
          ) : (
          <div
            className={cn(
              view === "grid"
                ? "grid gap-3 grid-cols-[repeat(auto-fill,minmax(248px,1fr))]"
                : "flex flex-col gap-1.5"
            )}
          >
            {items.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                variant={view}
                selected={selectedIds.includes(idea.id)}
                onSelectToggle={(id) => {
                  const next = selectedIds.includes(id)
                    ? selectedIds.filter((x) => x !== id)
                    : [...selectedIds, id];
                  select(next);
                }}
                onTagClick={(tagId) => {
                  void useApp.getState().navigate({ view: "tag", tagId, scope: "all", folderId: null });
                }}
              />
            ))}
          </div>
        )}
      </div>

      <NewIdeaDialog open={newIdeaOpen} onOpenChange={setNewIdeaOpen} />
      {reportOpen ? (
        <ReportDialog
          open
          onClose={() => setReportOpen(false)}
          options={{
            scope: nav.scope,
            folderId: nav.folderId,
            tagId: nav.tagId,
            search: searchTerm || null,
          }}
          defaultTitle={title}
        />
      ) : null}
    </div>
  );
}

function SortMenu({
  sort,
  desc,
  onChange,
}: {
  sort: string;
  desc: boolean;
  onChange: (sort: string, desc: boolean) => void;
}) {
  const options = [
    { value: "updated", label: "Recently updated" },
    { value: "created", label: "Recently created" },
    { value: "title", label: "Alphabetical" },
    { value: "favorite", label: "Favorites first" },
    { value: "status", label: "Status" },
  ];
  return (
    <DropdownMenu>
      <Tooltip label={t("Sort")}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon-sm">
            <ArrowDownUp className="h-3.5 w-3.5" />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{t("Sort by")}</DropdownMenuLabel>
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onSelect={() => onChange(o.value, o.value === "updated" || o.value === "created" ? true : desc)}
            className={sort === o.value ? "bg-accent/60" : undefined}
          >
            {o.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onChange(sort, !desc)}>
          <ArrowUpRight className={cn("transition-transform", desc ? "rotate-90" : "rotate-[-90deg]")} />
          {desc ? "Descending" : "Ascending"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FiltersPopover() {
  const { query, setQuery, tags, folders, nav } = useApp();
  const activeCount =
    (query.status ? 1 : 0) + (query.hasAttachments ? 1 : 0) + (query.hasImages ? 1 : 0) + (query.tagId ? 1 : 0);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon-sm" className="relative">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {activeCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-foreground">{t("Filters")}</span>
          <button
            className="text-[11px] font-medium text-primary hover:underline"
            onClick={() =>
              void setQuery({ status: null, tagId: null, hasAttachments: false, hasImages: false })
            }
          >
            {t("Reset")}</button>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">{t("Status")}</span>
          <div className="flex flex-wrap gap-1">
            <FilterChip active={!query.status} onClick={() => void setQuery({ status: null })}>
              {t("Any")}</FilterChip>
            {STATUSES.map((s) => (
              <FilterChip key={s.value} active={query.status === s.value} onClick={() => void setQuery({ status: s.value })}>
                {s.label}
              </FilterChip>
            ))}
          </div>
        </div>

        {tags.length > 0 ? (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">{t("Tag")}</span>
            <select
              value={query.tagId ?? ""}
              onChange={(e) => void setQuery({ tagId: e.target.value || null })}
              className="h-8 w-full rounded-lg border border-input bg-surface px-2 text-[12px]"
            >
              <option value="">{t("Any tag")}</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.count})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {nav.folderId ? (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">{t("Folders")}</span>
            <label className="flex items-center justify-between text-[12px]">
              {t("Include subfolders")}<input
                type="checkbox"
                className="accent-primary"
                checked={!!query.includeDescendants}
                onChange={(e) => void setQuery({ includeDescendants: e.target.checked })}
              />
            </label>
          </div>
        ) : null}

        <div className="space-y-1.5 pt-1">
          <label className="flex items-center justify-between text-[12px]">
            {t("Has attachments")}<input
              type="checkbox"
              className="accent-primary"
              checked={!!query.hasAttachments}
              onChange={(e) => void setQuery({ hasAttachments: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between text-[12px]">
            {t("Has images")}<input
              type="checkbox"
              className="accent-primary"
              checked={!!query.hasImages}
              onChange={(e) => void setQuery({ hasImages: e.target.checked })}
            />
          </label>
        </div>

        <div className="flex items-center gap-2 border-t border-border pt-2.5">
          <span className="text-[11px] text-muted-foreground">{t("Density")}</span>
          <select
            value={useApp.getState().settings.cardDensity}
            onChange={(e) => void useApp.getState().updateSettings({ cardDensity: e.target.value as "compact" | "comfortable" })}
            className="ml-auto h-7 rounded-md border border-input bg-surface px-1.5 text-[11px]"
          >
            <option value="comfortable">{t("Comfortable")}</option>
            <option value="compact">{t("Compact")}</option>
          </select>
        </div>
        <div className="text-[10.5px] text-muted-foreground">
          {folders.length} {t("folders ·")}{tags.length} {t("tags")}</div>
      </PopoverContent>
    </Popover>
  );
}

function FilterChip({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors",
        active
          ? "border-primary/40 bg-primary-soft text-primary"
          : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
