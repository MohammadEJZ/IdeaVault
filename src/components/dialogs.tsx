import * as React from "react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import type { Folder } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/inputs";
import {
  AlertDialog,
  AlertDialogContent,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/overlays";
import { FOLDER_COLORS } from "@/components/layout/colors";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function FolderDialog({
  open,
  onOpenChange,
  parentId,
  folder,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  parentId: string | null;
  folder?: Folder;
}) {
  const { folders, refreshMeta, refreshList, toast } = useApp();
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setName(folder?.name ?? "");
      setColor(folder?.color ?? null);
    }
  }, [open, folder]);

  const parent = parentId ? folders.find((f) => f.id === parentId) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (folder) {
        await api.updateFolder({ id: folder.id, name: name.trim(), color: color ?? "" });
      } else {
        await api.createFolder(name.trim(), parentId, color);
      }
      await Promise.all([refreshMeta(), refreshList()]);
      toast({ title: folder ? "Folder renamed" : "Folder created", variant: "success" });
      onOpenChange(false);
    } catch (err) {
      toast({ title: "Could not save folder", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit}>
          <DialogHeader
            title={folder ? "Rename folder" : parent ? `New subfolder in “${parent.name}”` : "New folder"}
            description={folder ? undefined : "Folders keep your ideas organised in a tree you control."}
          />
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="folder-name">{t("Folder name")}</Label>
              <Input
                id="folder-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("e.g. AI Agents")}
                maxLength={80}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("Colour")}</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setColor(null)}
                  className={cn(
                    "h-6 w-6 rounded-full border border-border bg-surface text-[10px] text-muted-foreground",
                    color === null && "ring-2 ring-ring ring-offset-2 ring-offset-popover"
                  )}
                >
                  —
                </button>
                {FOLDER_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={cn(
                      "h-6 w-6 rounded-full transition-transform hover:scale-110",
                      color === c && "ring-2 ring-ring ring-offset-2 ring-offset-popover"
                    )}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancel")}</Button>
            <Button type="submit" disabled={!name.trim()} loading={busy}>
              {folder ? "Save" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
  busy,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive={destructive}
        onConfirm={() => void onConfirm()}
      >
        {children}
        {busy ? <p className="mt-3 text-[11.5px] text-muted-foreground">Working…</p> : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function NewIdeaDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { nav, settings, createIdea } = useApp();
  const [title, setTitle] = React.useState("");
  const [folderId, setFolderId] = React.useState<string | null>(nav.folderId);
  const [busy, setBusy] = React.useState(false);
  const { folders } = useApp();

  React.useEffect(() => {
    if (open) {
      setTitle("");
      setFolderId(nav.folderId);
    }
  }, [open, nav.folderId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const idea = await createIdea({
      title: title.trim() || "Untitled idea",
      folderId,
      status: settings.defaultStatus ?? "inbox",
    });
    setBusy(false);
    if (idea) {
      onOpenChange(false);
      void useApp.getState().openIdea(idea.id);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit}>
          <DialogHeader title={t("New idea")} description={t("Give it a name — you can write the rest in the editor.")} />
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="idea-title">{t("Title")}</Label>
              <Input
                id="idea-title"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("What is the idea?")}
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="idea-folder">{t("Folder")}</Label>
              <select
                id="idea-folder"
                value={folderId ?? ""}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="h-8.5 w-full rounded-lg border border-input bg-surface px-2.5 text-[12.5px]"
              >
                <option value="">{t("No folder (top level)")}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path || f.name}
                  </option>
                ))}
              </select>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancel")}</Button>
            <Button type="submit" loading={busy}>
              {t("Create & open")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
