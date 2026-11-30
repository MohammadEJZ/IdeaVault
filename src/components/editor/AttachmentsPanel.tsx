import * as React from "react";
import {
  Copy,
  ExternalLink,
  File as FileIcon,
  FileText,
  FolderSearch,
  Image as ImageIcon,
  Music,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Video,
  FileArchive,
  Table2,
} from "lucide-react";
import type { Attachment } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { assetUrl, cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/inputs";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  Tooltip,
} from "@/components/ui/overlays";
import { ConfirmDialog } from "@/components/dialogs";
import { t } from "@/lib/i18n";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  pdf: FileText,
  audio: Music,
  video: Video,
  text: FileText,
  document: FileText,
  sheet: Table2,
  archive: FileArchive,
  file: FileIcon,
};

export function AttachmentsPanel({
  ideaId,
  attachments,
  onChanged,
  compact,
}: {
  ideaId: string;
  attachments: Attachment[];
  onChanged: () => Promise<void> | void;
  compact?: boolean;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = React.useState(false);
  const [preview, setPreview] = React.useState<Attachment | null>(null);
  const [renaming, setRenaming] = React.useState<Attachment | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [removing, setRemoving] = React.useState<Attachment | null>(null);
  const [dragOver, setDragOver] = React.useState(false);

  const add = async () => {
    setBusy(true);
    try {
      const added = await api.attachmentPickAdd(ideaId);
      if (added.length) {
        await onChanged();
        toast({ title: `Added ${added.length} attachment${added.length === 1 ? "" : "s"}`, variant: "success" });
      }
    } catch (e) {
      toast({ title: "Could not attach file", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const addPaths = async (paths: string[]) => {
    if (!paths.length) return;
    setBusy(true);
    try {
      const added = await api.attachmentAddPaths(ideaId, paths);
      if (added.length) {
        await onChanged();
        toast({ title: `Added ${added.length} attachment${added.length === 1 ? "" : "s"}`, variant: "success" });
      }
    } catch (e) {
      toast({ title: "Could not attach file", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  // Drag & drop from the OS (Tauri forwards real file paths).
  React.useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const { getCurrentWebview } = await import("@tauri-apps/api/webview");
        const off = await getCurrentWebview().onDragDropEvent((event) => {
          if (event.payload.type === "over") setDragOver(true);
          else if (event.payload.type === "leave") setDragOver(false);
          else if (event.payload.type === "drop") {
            setDragOver(false);
            void addPaths(event.payload.paths);
          }
        });
        if (cancelled) off();
        else unlisten = off;
      } catch {
        /* running outside Tauri */
      }
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideaId]);

  const doRemove = async () => {
    if (!removing) return;
    try {
      await api.attachmentRemove(removing.id);
      await onChanged();
      toast({ title: "Attachment removed" });
    } catch (e) {
      toast({ title: "Could not remove", description: errorMessage(e), variant: "error" });
    } finally {
      setRemoving(null);
    }
  };

  const doRename = async () => {
    if (!renaming) return;
    try {
      await api.attachmentRename(renaming.id, renameValue);
      await onChanged();
      setRenaming(null);
      toast({ title: "Attachment renamed" });
    } catch (e) {
      toast({ title: "Could not rename", description: errorMessage(e), variant: "error" });
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-surface p-3 transition-colors",
        dragOver && "border-primary/60 bg-primary-soft/40"
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-foreground">
          <Paperclip className="h-3 w-3 text-muted-foreground" />
          {t("Attachments")}<span className="rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground">
            {attachments.length}
          </span>
        </div>
        <Tooltip label={t("Add files")}>
          <Button variant="ghost" size="icon-xs" onClick={() => void add()} loading={busy}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
      </div>

      {attachments.length === 0 ? (
        <button
          onClick={() => void add()}
          className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-border px-3 py-4 text-center transition-colors hover:border-primary/40 hover:bg-primary-soft/30"
        >
          <Paperclip className="h-4 w-4 text-muted-foreground" />
          <span className="text-[11px] font-medium text-foreground">{t("Drop files here or click to attach")}</span>
          <span className="text-[10px] text-muted-foreground">{t("Images, PDFs, documents, audio, video")}</span>
        </button>
      ) : (
        <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-2")}>
          {attachments.map((a) => {
            const Icon = ICONS[a.kind] ?? FileIcon;
            const isImage = a.kind === "image";
            return (
              <div
                key={a.id}
                className="group relative overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-border/80"
              >
                {isImage ? (
                  <button
                    onClick={() => setPreview(a)}
                    className="block h-20 w-full overflow-hidden bg-surface-muted"
                  >
                    <img src={assetUrl(a.absPath) ?? ""} alt={a.filename} className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ) : null}
                <div className="flex items-center gap-1.5 px-2 py-1.5">
                  <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <button
                    onClick={() => void api.openPath(a.absPath).catch(() => toast({ title: "Could not open file", variant: "error" }))}
                    className="min-w-0 flex-1 truncate text-left text-[10.5px] font-medium text-foreground hover:underline"
                    title={a.filename}
                  >
                    {a.filename}
                  </button>
                  <span className="shrink-0 text-[9.5px] tabular-nums text-muted-foreground">
                    {formatBytes(a.size)}
                  </span>
                </div>
                <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <MiniBtn label={t("Open")} onClick={() => void api.openPath(a.absPath)}>
                    <ExternalLink className="h-3 w-3" />
                  </MiniBtn>
                  <MiniBtn label={t("Show in Explorer")} onClick={() => void api.revealPath(a.absPath)}>
                    <FolderSearch className="h-3 w-3" />
                  </MiniBtn>
                  <MiniBtn
                    label={t("Copy path")}
                    onClick={() =>
                      void api.copyText(a.absPath).then(() => toast({ title: "File path copied" }))
                    }
                  >
                    <Copy className="h-3 w-3" />
                  </MiniBtn>
                  <MiniBtn
                    label={t("Rename")}
                    onClick={() => {
                      setRenaming(a);
                      setRenameValue(a.filename);
                    }}
                  >
                    <Pencil className="h-3 w-3" />
                  </MiniBtn>
                  <MiniBtn label={t("Remove")} danger onClick={() => setRemoving(a)}>
                    <Trash2 className="h-3 w-3" />
                  </MiniBtn>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dragOver ? (
        <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-primary">
          <RefreshCw className="h-3 w-3 animate-spin" /> {t("Drop to attach")}</p>
      ) : null}

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent size="lg" className="max-w-[min(900px,92vw)]">
          <DialogHeader title={preview?.filename ?? ""} description={preview ? formatBytes(preview.size) : undefined} />
          <DialogBody className="max-h-[70vh] overflow-auto bg-surface-muted/40">
            {preview?.kind === "image" ? (
              <img src={assetUrl(preview.absPath) ?? ""} alt={preview.filename} className="mx-auto max-h-[64vh] rounded-lg object-contain" />
            ) : preview?.kind === "pdf" ? (
              <iframe
                src={assetUrl(preview.absPath) ?? ""}
                title={preview.filename}
                className="h-[64vh] w-full rounded-lg border border-border bg-white"
              />
            ) : (
              <div className="py-10 text-center text-[12px] text-muted-foreground">
                {t("Preview is not available for this file type. Open it with its default application.")}</div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => preview && void api.revealPath(preview.absPath)}>
              {t("Show in Explorer")}</Button>
            <Button onClick={() => preview && void api.openPath(preview.absPath)}>{t("Open file")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!renaming} onOpenChange={(v) => !v && setRenaming(null)}>
        <DialogContent size="sm">
          <DialogHeader title={t("Rename attachment")} description={t("The file on disk is renamed too.")} />
          <DialogBody>
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && void doRename()}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              {t("Cancel")}</Button>
            <Button onClick={() => void doRename()} disabled={!renameValue.trim()}>
              {t("Rename")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {removing ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setRemoving(null)}
          title={t("Remove this attachment?")}
          description={`“${removing.filename}” will be deleted from the vault. This cannot be undone.`}
          confirmLabel={t("Remove")}
          destructive
          onConfirm={doRemove}
        />
      ) : null}
    </div>
  );
}

function MiniBtn({
  children,
  label,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <Tooltip label={label} delay={500}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className={cn(
          "rounded border border-border bg-popover/95 p-1 text-muted-foreground shadow-xs transition-colors hover:text-foreground",
          danger && "hover:border-destructive/40 hover:bg-destructive-soft hover:text-destructive"
        )}
        aria-label={label}
      >
        {children}
      </button>
    </Tooltip>
  );
}
