import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  ChevronDown,
  Circle,
  Copy,
  Eye,
  FolderClosed,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Star,
  Trash2,
  Type,
  MoreHorizontal,
  Code2,
  Columns2,
  ImagePlus,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import type { Idea, Priority, Status } from "@/lib/types";
import { PRIORITIES, PRIORITY_LABELS, STATUSES } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import {
  assetUrl,
  cn,
  detectDirection,
  relativeTime,
  resolveContentAssets,
  vaultAbs,
} from "@/lib/utils";
import { countChars, countWords, mdToHtml } from "@/lib/markdown";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/inputs";
import { Skeleton, StatusBadge, StatusDot, TagChip, Badge } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { ConfirmDialog } from "@/components/dialogs";
import { RichText } from "@/components/editor/RichText";
import { AttachmentsPanel } from "@/components/editor/AttachmentsPanel";
import { CoverPicker } from "@/components/editor/CoverPicker";
import { IdeaTasks } from "@/pages/Tasks";
import { TagPicker } from "@/components/editor/TagPicker";
import { localeForDate, statusLabel, t } from "@/lib/i18n";

type SaveState = "idle" | "saving" | "saved" | "error";

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    idea: loaded,
    ideaLoading,
    folders,
    tags,
    settings,
    boot,
    openIdea,
    refreshList,
    refreshMeta,
    toast,
    reloadIdea,
    updateSettings,
    goBack,
  } = useApp();

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [content, setContent] = React.useState("");
  const [mode, setMode] = React.useState<"rich" | "source">(settings.editorMode ?? "rich");
  const [save, setSave] = React.useState<SaveState>("idle");
  const [revision, setRevision] = React.useState(0);
  const [showMeta, setShowMeta] = React.useState(true);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [coverOpen, setCoverOpen] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const dirtyRef = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentId = React.useRef<string | null>(null);
  const loadedRevision = React.useRef(0);

  // Load (or switch) the active idea.
  React.useEffect(() => {
    if (!id) return;
    if (currentId.current === id && loaded?.id === id) return;
    void (async () => {
      const s = useApp.getState();
      if (s.idea?.id !== id) await s.openIdea(id);
      const fresh = useApp.getState().idea;
      if (!fresh) return;
      currentId.current = id;
      setTitle(fresh.title);
      setDescription(fresh.description);
      setContent(fresh.content);
      setSave("saved");
      setDirty(false);
      dirtyRef.current = false;
      setRevision((r) => r + 1);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loaded?.id]);

  const idea = loaded?.id === id ? loaded : null;
  const vaultPath = boot?.vault.path ?? "";

  const flush = React.useCallback(
    async (silent = false) => {
      const target = currentId.current;
      // Never save before the idea has actually loaded into the local fields.
      if (!target || target !== id || loaded?.id !== target) return;
      if (timer.current) clearTimeout(timer.current);
      if (!dirtyRef.current) {
        if (!silent) setSave("saved");
        return;
      }
      setSave("saving");
      try {
        await api.updateIdea(target, { title, description, content });
        dirtyRef.current = false;
        setDirty(false);
        setSave("saved");
        void refreshMeta();
      } catch (e) {
        setSave("error");
        toast({ title: "Could not save", description: errorMessage(e), variant: "error" });
      }
    },
    [title, description, content, refreshMeta, toast, id, loaded?.id]
  );

  const markDirty = () => {
    dirtyRef.current = true;
    setDirty(true);
    setSave("idle");
    if (!settings.autosave) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  };

  // Warn when leaving with unsaved work.
  React.useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        void flush(true);
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [flush]);

  const goBackSafe = async () => {
    if (dirtyRef.current) await flush(true);
    await refreshList();
    void navigate(-1);
  };

  const reResolve = React.useCallback(
    (html: string) => resolveContentAssets(html, idea?.attachments ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idea?.attachments.map((a) => `${a.id}:${a.absPath}`).join("|")]
  );

  if (!id) return null;

  if (!idea) {
    return (
      <div className="flex-1 space-y-3 overflow-y-auto p-8">
        {ideaLoading ? (
          <>
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-6 h-64 w-full" />
          </>
        ) : (
          <div className="py-20 text-center text-[13px] text-muted-foreground">{t("This idea could not be found.")}</div>
        )}
      </div>
    );
  }

  const dir = detectDirection(title || content);
  const words = countWords(content);

  const patch = async (input: Parameters<typeof api.updateIdea>[1]) => {
    try {
      await api.updateIdea(idea.id, input);
      await reloadIdea();
      await refreshList();
      await refreshMeta();
    } catch (e) {
      toast({ title: "Could not update", description: errorMessage(e), variant: "error" });
    }
  };

  const setTags = async (names: string[]) => {
    await patch({ tags: names });
  };

  const addImageToContent = async () => {
    try {
      const added = await api.attachmentPickAdd(idea.id);
      if (!added.length) return;
      await reloadIdea();
      const img = added.find((a) => a.kind === "image");
      if (img) {
        const rel = img.relPath.split("/").slice(-2).join("/");
        const snippet = `\n\n![${img.filename}](${rel})\n`;
        const next = content + snippet;
        setContent(next);
        dirtyRef.current = true;
        setDirty(true);
        await flush();
      }
      toast({ title: `Attached ${added.length} file${added.length === 1 ? "" : "s"}`, variant: "success" });
    } catch (e) {
      toast({ title: "Could not attach", description: errorMessage(e), variant: "error" });
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-background/85 px-4 py-2 backdrop-blur">
        <Tooltip label={t("Back")} shortcut="Alt ←">
          <Button variant="ghost" size="icon-sm" onClick={() => void goBackSafe()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Tooltip>
        <div className="min-w-0 flex-1 text-[11.5px] text-muted-foreground">
          <span className="flex items-center gap-1.5 truncate">
            {idea.folderPath ? (
              <>
                <FolderClosed className="h-3 w-3 shrink-0" />
                <span className="truncate">{idea.folderPath}</span>
              </>
            ) : (
              <span>{t("Top level")}</span>
            )}
            <span className="text-muted-foreground/50">/</span>
            <span className="truncate text-foreground/80">{idea.title}</span>
          </span>
        </div>

        <SaveIndicator state={save} dirty={dirty} updatedAt={idea.updatedAt} onSave={() => void flush()} />

        <div className="flex items-center gap-1">
          <Tooltip label={idea.favorite ? "Remove favorite" : "Add favorite"} shortcut="Ctrl D">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void patch({ favorite: !idea.favorite })}
              className={idea.favorite ? "text-amber" : ""}
            >
              <Star className={cn("h-4 w-4", idea.favorite && "fill-amber")} />
            </Button>
          </Tooltip>
          <Tooltip label={t("Rich text / Markdown")}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                const next = mode === "rich" ? "source" : "rich";
                setMode(next);
                void updateSettings({ editorMode: next });
                if (next === "rich") setRevision((r) => r + 1);
              }}
            >
              {mode === "rich" ? <Code2 className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </Tooltip>
          <Tooltip label={showMeta ? "Hide details" : "Show details"}>
            <Button variant="ghost" size="icon-sm" onClick={() => setShowMeta((v) => !v)}>
              {showMeta ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </Button>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{t("Idea")}</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() =>
                  void api.duplicateIdea(idea.id).then(async (copy) => {
                    await refreshList();
                    await refreshMeta();
                    toast({ title: "Idea duplicated" });
                    void navigate(`/idea/${copy.id}`);
                  })
                }
              >
                <Copy /> {t("Duplicate")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void patch({ archived: !idea.archived })}>
                {idea.archived ? <ArchiveRestore /> : <Archive />}
                {idea.archived ? "Unarchive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  void api.copyText(idea.id).then(() => toast({ title: "Idea ID copied" }))
                }
              >
                <Copy /> {t("Copy idea ID")}</DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  void api
                    .copyText(`ideavault://idea/${idea.id}`)
                    .then(() => toast({ title: "Internal link copied" }))
                }
              >
                <Copy /> {t("Copy internal link")}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => setConfirmDelete(true)}>
                <Trash2 /> {t("Move to trash")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Document */}
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[760px] px-7 pb-24 pt-7">
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              onBlur={() => void flush(true)}
              dir={detectDirection(title)}
              placeholder={t("Untitled idea")}
              className="w-full border-0 bg-transparent p-0 text-[27px] font-semibold leading-tight tracking-[-0.025em] text-foreground outline-none placeholder:text-muted-foreground/40"
            />
            <textarea
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                markDirty();
              }}
              onBlur={() => void flush(true)}
              dir={detectDirection(description)}
              placeholder={t("One line that captures it…")}
              rows={2}
              className="mt-2 w-full resize-none border-0 bg-transparent p-0 text-[13.5px] leading-relaxed text-muted-foreground outline-none placeholder:text-muted-foreground/40"
            />

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-surface-muted">
                    <StatusDot status={idea.status} />
                    {statusLabel(idea.status)}
                    <ChevronDown className="h-3 w-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {STATUSES.map((s) => (
                    <DropdownMenuItem key={s.value} onSelect={() => void patch({ status: s.value as Status })}>
                      <StatusDot status={s.value} /> {statusLabel(s.value)}
                      {idea.status === s.value ? <Check className="ml-auto !h-3 !w-3 text-primary" /> : null}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <TagPicker
                tags={tags}
                selected={idea.tags}
                onChange={(names) => void setTags(names)}
              />

              <span className="ml-auto flex items-center gap-2 text-[10.5px] tabular-nums text-muted-foreground">
                <Type className="h-3 w-3" />
                {words} {t("words ·")}{countChars(content)} {t("chars")}</span>
            </div>

            <div className="mt-5 flex min-h-[46vh] flex-col">
              {mode === "rich" ? (
                <RichText
                  initialMarkdown={content}
                  revision={revision}
                  onChange={(md) => {
                    setContent(md);
                    markDirty();
                  }}
                  fontSize={settings.editorFontSize}
                  fontFamily={settings.editorFontFamily}
                  placeholder={'Write the idea. Markdown shortcuts work — "# " for a heading, "- " for a list, "- [ ] " for a checklist.'}
                  resolveImages={reResolve}
                  onAddImage={() => void addImageToContent()}
                />
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="mb-2 flex items-center justify-between rounded-lg border border-border bg-surface px-2 py-1">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Code2 className="h-3 w-3" /> {t("Markdown source")}</span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="xs" onClick={() => void addImageToContent()}>
                        <ImagePlus className="h-3 w-3" /> {t("Image")}</Button>
                      <Button variant="ghost" size="xs" onClick={() => setRevision((r) => r + 1)}>
                        <Columns2 className="h-3 w-3" /> {t("Preview")}</Button>
                    </div>
                  </div>
                  <textarea
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      markDirty();
                    }}
                    onBlur={() => void flush(true)}
                    dir={detectDirection(content)}
                    spellCheck={false}
                    className="min-h-[40vh] flex-1 resize-none rounded-lg border border-border bg-surface p-4 font-mono text-[12.5px] leading-[1.75] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                    placeholder={t("Write in Markdown. Persian, Arabic and English all work.")}
                  />
                  <div
                    className="prose-vault bidi mt-4 rounded-lg border border-dashed border-border bg-surface-muted/30 p-4"
                    dir={dir}
                    dangerouslySetInnerHTML={{ __html: reResolve(mdToHtml(content)) }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Meta panel */}
        {showMeta ? (
          <aside className="hidden w-[290px] shrink-0 overflow-y-auto border-l border-border bg-surface-muted/40 p-4 xl:block">
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {t("Details")}</h3>

            <div className="mb-4 space-y-1">
              <MetaLabel>{t("Folder")}</MetaLabel>
              <select
                value={idea.folderId ?? ""}
                onChange={(e) => void patch({ folderId: e.target.value || null, clearFolder: !e.target.value })}
                className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12px]"
              >
                <option value="">{t("Top level")}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path || f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-4 space-y-1">
              <MetaLabel>{t("Priority")}</MetaLabel>
              <div className="grid grid-cols-3 gap-1">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    onClick={() => void patch({ priority: idea.priority === p ? "" : p })}
                    className={cn(
                      "flex-1 rounded-md border px-1.5 py-1 text-[10.5px] font-medium capitalize transition-colors",
                      idea.priority === p
                        ? "border-primary/40 bg-primary-soft text-primary"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {t(PRIORITY_LABELS[p]?.label ?? p)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4 space-y-1">
              <MetaLabel>{t("Direction")}</MetaLabel>
              <div className="flex gap-1">
                {[
                  { v: "auto", l: "Auto" },
                  { v: "ltr", l: "LTR" },
                  { v: "rtl", l: "RTL" },
                ].map((o) => (
                  <button
                    key={o.v}
                    onClick={() => {
                      const el = document.querySelector(".prose-vault") as HTMLElement | null;
                      if (el) el.dir = o.v === "auto" ? detectDirection(content) : o.v;
                    }}
                    className={cn(
                      "flex-1 rounded-md border px-1.5 py-1 text-[10.5px] font-medium transition-colors",
                      "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4 space-y-1.5">
              <MetaLabel>{t("Tags")}</MetaLabel>
              <div className="flex flex-wrap gap-1">
                {idea.tags.length ? (
                  idea.tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)
                ) : (
                  <span className="text-[11px] text-muted-foreground">{t("No tags yet")}</span>
                )}
              </div>
            </div>

            <IdeaTasks ideaId={idea.id} />

            <AttachmentsPanel
              ideaId={idea.id}
              attachments={idea.attachments}
              compact
              onChanged={async () => {
                await reloadIdea();
                await refreshList();
              }}
            />

            <div className="mt-4 space-y-2 rounded-xl border border-border bg-surface p-3 text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Created")}</span>
                <span className="font-medium">
                  {new Date(idea.createdAt).toLocaleString(localeForDate(), {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Updated")}</span>
                <span className="font-medium">{relativeTime(idea.updatedAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">{t("ID")}</span>
                <button
                  className="truncate font-mono text-[10px] text-muted-foreground hover:text-foreground"
                  onClick={() => void api.copyText(idea.id).then(() => toast({ title: "Idea ID copied" }))}
                  title={idea.id}
                >
                  {idea.id}
                </button>
              </div>
              {idea.isSample ? <Badge variant="muted">{t("Demo content")}</Badge> : null}
            </div>

            <div className="mt-4">
              <MetaLabel>{t("Cover")}</MetaLabel>
              {idea.coverImage ? (
                <button
                  onClick={() => setCoverOpen(true)}
                  className="mt-1 block w-full overflow-hidden rounded-lg border border-border transition-colors hover:border-primary/40"
                >
                  <img
                    src={assetUrl(vaultAbs(vaultPath, idea.coverImage)) ?? ""}
                    alt="Cover"
                    className="h-28 w-full object-cover"
                  />
                </button>
              ) : null}
              <Button
                variant="outline"
                size="xs"
                className="mt-1 w-full"
                onClick={() => setCoverOpen(true)}
              >
                <ImagePlus className="h-3 w-3" />
                {idea.coverImage ? t("Change cover") : t("Add a cover")}
              </Button>
            </div>
          </aside>
        ) : null}
      </div>

      {coverOpen ? (
        <CoverPicker
          open
          idea={idea}
          onClose={() => setCoverOpen(false)}
          onChanged={async () => {
            await reloadIdea();
            await refreshList();
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setConfirmDelete(false)}
          title={t("Move this idea to trash?")}
          description={`“${idea.title}” will be moved to trash. You can restore it from Trash.`}
          confirmLabel={t("Move to trash")}
          destructive
          onConfirm={async () => {
            await api.deleteIdea(idea.id);
            setConfirmDelete(false);
            await refreshList();
            await refreshMeta();
            toast({ title: "Idea moved to trash" });
            void navigate(-1);
          }}
        />
      ) : null}
    </div>
  );
}

function MetaLabel({ children }: { children: React.ReactNode }) {
  return <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{children}</span>;
}

function SaveIndicator({
  state,
  dirty,
  updatedAt,
  onSave,
}: {
  state: SaveState;
  dirty: boolean;
  updatedAt: string;
  onSave: () => void;
}) {
  if (state === "saving") {
    return (
      <span className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </span>
    );
  }
  if (state === "error") {
    return (
      <button
        onClick={onSave}
        className="flex items-center gap-1.5 rounded-md bg-destructive-soft px-2 py-1 text-[11px] font-medium text-destructive"
      >
        {t("Save failed — retry")}</button>
    );
  }
  if (dirty) {
    return (
      <span className="flex items-center gap-1.5 rounded-md bg-amber-soft px-2 py-1 text-[11px] font-medium text-amber">
        <Circle className="h-2 w-2 fill-current" /> {t("Unsaved changes")}</span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground">
      <Check className="h-3 w-3 text-success" /> {t("Saved")}{relativeTime(updatedAt)}
    </span>
  );
}

export type { Priority };
