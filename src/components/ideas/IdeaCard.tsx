import * as React from "react";
import { useNavigate } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  Copy,
  ExternalLink,
  FolderClosed,
  Link2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import type { IdeaSummary } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { assetUrl, cn, detectDirection, relativeTime, vaultAbs } from "@/lib/utils";
import { StatusBadge, TagChip } from "@/components/ui/misc";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { ConfirmDialog } from "@/components/dialogs";
import { t } from "@/lib/i18n";

interface Props {
  idea: IdeaSummary;
  variant: "grid" | "list";
  selected?: boolean;
  onSelectToggle?: (id: string, e: React.MouseEvent) => void;
  onTagClick?: (tagId: string) => void;
}

export function IdeaCard({ idea, variant, selected, onSelectToggle, onTagClick }: Props) {
  const { settings, toast, refreshList, refreshMeta, openIdea } = useApp();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const vaultPath = useApp((s) => s.boot?.vault.path ?? "");
  const cover = idea.coverImage ? assetUrl(vaultAbs(vaultPath, idea.coverImage)) : null;
  const dir = detectDirection(idea.title);
  const compact = settings.cardDensity === "compact";

  const act = {
    async toggleFavorite() {
      try {
        await api.updateIdea(idea.id, { favorite: !idea.favorite });
        await refreshList();
      } catch (e) {
        toast({ title: "Could not update", description: errorMessage(e), variant: "error" });
      }
    },
    async duplicate() {
      try {
        const copy = await api.duplicateIdea(idea.id);
        await Promise.all([refreshList(), refreshMeta()]);
        toast({ title: "Idea duplicated", description: copy.title });
      } catch (e) {
        toast({ title: "Could not duplicate", description: errorMessage(e), variant: "error" });
      }
    },
    async archive() {
      try {
        await api.updateIdea(idea.id, { archived: !idea.archived });
        await Promise.all([refreshList(), refreshMeta()]);
        toast({ title: idea.archived ? "Idea restored" : "Idea archived" });
      } catch (e) {
        toast({ title: "Could not archive", description: errorMessage(e), variant: "error" });
      }
    },
    async remove() {
      try {
        await api.deleteIdea(idea.id);
        await Promise.all([refreshList(), refreshMeta()]);
        toast({
          title: "Idea moved to trash",
          description: idea.title,
          action: {
            label: "Undo",
            onClick: async () => {
              await api.restoreIdea(idea.id);
              await Promise.all([refreshList(), refreshMeta()]);
            },
          },
        });
      } catch (e) {
        toast({ title: "Could not delete", description: errorMessage(e), variant: "error" });
      }
    },
    async restore() {
      try {
        await api.restoreIdea(idea.id);
        await Promise.all([refreshList(), refreshMeta()]);
        toast({ title: "Idea restored" });
      } catch (e) {
        toast({ title: "Could not restore", description: errorMessage(e), variant: "error" });
      }
    },
    async purge() {
      try {
        await api.purgeIdea(idea.id);
        await Promise.all([refreshList(), refreshMeta()]);
        toast({ title: "Idea deleted permanently" });
      } catch (e) {
        toast({ title: "Could not delete", description: errorMessage(e), variant: "error" });
      }
    },
    copyId() {
      void api.copyText(idea.id).then(() => toast({ title: "Idea ID copied" }));
    },
    copyLink() {
      void api
        .copyText(`ideavault://idea/${idea.id}`)
        .then(() => toast({ title: "Internal link copied" }));
    },
    openFile() {
      void navigate(`/idea/${idea.id}`);
    },
  };

  const open = () => void openIdea(idea.id);

  const onDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("application/ideavault-ideas", JSON.stringify([idea.id]));
    e.dataTransfer.effectAllowed = "move";
  };

  const body = (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={onDragStart}
      onClick={(e) => {
        if (onSelectToggle && (e.ctrlKey || e.metaKey || e.shiftKey)) {
          onSelectToggle(idea.id, e);
          return;
        }
        open();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") open();
      }}
      className={cn(
        "group/card relative flex cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left shadow-card transition-all duration-150",
        "hover:border-border hover:shadow-lifted hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        selected && "ring-2 ring-primary/50 border-primary/40",
        variant === "grid" ? "flex-col" : "flex-row items-center gap-3 px-3 py-2.5"
      )}
    >
      {variant === "grid" && cover ? (
        <div className="relative h-32 w-full overflow-hidden bg-surface-muted">
          <img
            src={cover}
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 transition-opacity group-hover/card:opacity-100" />
        </div>
      ) : null}

      <div className={cn("flex min-w-0 flex-1 flex-col", variant === "grid" ? (compact ? "gap-1 p-2.5" : "gap-1.5 p-3.5") : "gap-0.5 py-0.5")}>
        <div className="flex items-start gap-1.5">
          <h3
            dir={dir}
            className={cn(
              "min-w-0 flex-1 truncate font-semibold leading-snug text-foreground",
              variant === "grid" ? "text-[13.5px]" : "text-[12.5px]"
            )}
          >
            {idea.title}
          </h3>
          {idea.favorite ? (
            <Star className="mt-[2px] h-3.5 w-3.5 shrink-0 fill-amber text-amber" />
          ) : null}
          {idea.isSample ? (
            <span className="mt-[2px] shrink-0 rounded bg-muted px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t("Demo")}</span>
          ) : null}
        </div>

        {idea.description || idea.excerpt ? (
          <p
            dir={detectDirection(idea.description || idea.excerpt || "")}
            className={cn(
              "line-clamp-2-custom text-[11.5px] leading-relaxed text-muted-foreground",
              variant === "list" && "line-clamp-1"
            )}
          >
            {idea.description || idea.excerpt}
          </p>
        ) : null}

        <div className={cn("flex flex-wrap items-center gap-1.5", variant === "grid" ? "mt-auto pt-1.5" : "pt-1")}>
          <StatusBadge status={idea.status} />
          {idea.tags.slice(0, variant === "grid" ? 2 : 3).map((t) => (
            <TagChip
              key={t.id}
              name={t.name}
              color={t.color}
              size="sm"
              onClick={onTagClick ? () => onTagClick(t.id) : undefined}
            />
          ))}
          {idea.tags.length > (variant === "grid" ? 2 : 3) ? (
            <span className="text-[10px] text-muted-foreground">+{idea.tags.length - (variant === "grid" ? 2 : 3)}</span>
          ) : null}
        </div>

        <div className="mt-1 flex items-center gap-2 text-[10.5px] text-muted-foreground/90">
          {idea.folderPath ? (
            <span className="flex min-w-0 items-center gap-1">
              <FolderClosed className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{idea.folderPath}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground/60">
              <FolderClosed className="h-2.5 w-2.5" /> {t("Top level")}</span>
          )}
          {idea.attachmentCount > 0 ? (
            <span className="flex shrink-0 items-center gap-0.5">
              <Paperclip className="h-2.5 w-2.5" />
              {idea.attachmentCount}
            </span>
          ) : null}
          <span className="ml-auto shrink-0 tabular-nums">{relativeTime(idea.updatedAt)}</span>
        </div>
      </div>

      {variant === "grid" ? (
        <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover/card:opacity-100">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                onClick={(e) => e.stopPropagation()}
                className="rounded-md bg-black/25 p-1.5 text-white backdrop-blur-sm transition-colors hover:bg-black/40"
                aria-label={t("Idea actions")}
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <CardMenu idea={idea} act={act} onDelete={() => setConfirmDelete(true)} />
          </DropdownMenu>
        </div>
      ) : (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent group-hover/card:opacity-100" aria-label={t("Idea actions")}>
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <CardMenu idea={idea} act={act} onDelete={() => setConfirmDelete(true)} />
          </DropdownMenu>
        </div>
      )}
    </div>
  );

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{body}</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={open}>
            <Pencil /> {t("Open")}</ContextMenuItem>
          <ContextMenuItem onSelect={() => void act.toggleFavorite()}>
            <Star /> {idea.favorite ? "Remove from favorites" : "Add to favorites"}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => void act.duplicate()}>
            <Copy /> {t("Duplicate")}</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => void act.archive()}>
            {idea.archived ? <ArchiveRestore /> : <Archive />}
            {idea.archived ? "Unarchive" : "Archive"}
          </ContextMenuItem>
          <ContextMenuItem onSelect={act.copyId}>
            <Link2 /> {t("Copy idea ID")}</ContextMenuItem>
          <ContextMenuItem onSelect={act.copyLink}>
            <ExternalLink /> {t("Copy internal link")}</ContextMenuItem>
          <ContextMenuSeparator />
          {idea.deletedAt ? (
            <>
              <ContextMenuItem onSelect={() => void act.restore()}>
                <ArchiveRestore /> {t("Restore from trash")}</ContextMenuItem>
              <ContextMenuItem destructive onSelect={() => setConfirmDelete(true)}>
                <Trash2 /> {t("Delete forever")}</ContextMenuItem>
            </>
          ) : (
            <ContextMenuItem destructive onSelect={() => setConfirmDelete(true)}>
              <Trash2 /> {t("Move to trash")}</ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>

      {confirmDelete ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setConfirmDelete(false)}
          title={idea.deletedAt ? "Delete this idea forever?" : "Move this idea to trash?"}
          description={
            idea.deletedAt
              ? "This removes the idea, its Markdown file and its attachments permanently. This cannot be undone."
              : `“${idea.title}” will be moved to trash. You can restore it later from Trash.`
          }
          confirmLabel={idea.deletedAt ? "Delete forever" : "Move to trash"}
          destructive
          onConfirm={() => {
            void (idea.deletedAt ? act.purge() : act.remove());
            setConfirmDelete(false);
          }}
        />
      ) : null}
    </>
  );
}

function CardMenu({
  idea,
  act,
  onDelete,
}: {
  idea: IdeaSummary;
  act: Record<string, () => void | Promise<void>> & { copyId: () => void; copyLink: () => void };
  onDelete: () => void;
}) {
  return (
    <DropdownMenuContent align="end" className="w-52">
      <DropdownMenuItem onSelect={() => void act.toggleFavorite()}>
        <Star /> {idea.favorite ? "Unfavorite" : "Favorite"}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => void act.duplicate()}>
        <Copy /> {t("Duplicate")}</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => void act.archive()}>
        {idea.archived ? <ArchiveRestore /> : <Archive />}
        {idea.archived ? "Unarchive" : "Archive"}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={act.copyId}>
        <Link2 /> {t("Copy idea ID")}</DropdownMenuItem>
      <DropdownMenuItem onSelect={act.copyLink}>
        <ExternalLink /> {t("Copy internal link")}</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem destructive onSelect={onDelete}>
        <Trash2 /> {idea.deletedAt ? "Delete forever" : "Move to trash"}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

/** Cover images are stored as vault-relative paths; the editor resolves them for us. */
function resolveAbs(idea: IdeaSummary): string | null {
  if (!idea.coverImage) return null;
  if (/^[a-zA-Z]:[\\/]/.test(idea.coverImage)) return idea.coverImage;
  return (idea as unknown as { coverAbs?: string }).coverAbs ?? null;
}

