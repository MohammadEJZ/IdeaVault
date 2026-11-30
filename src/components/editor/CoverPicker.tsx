import * as React from "react";
import { ImagePlus, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import type { Attachment, Idea } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { assetUrl, cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/overlays";

/** Pick a cover/banner image for an idea: from its attachments or by uploading a new one. */
export function CoverPicker({
  open,
  idea,
  onClose,
  onChanged,
}: {
  open: boolean;
  idea: Idea;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = React.useState(false);
  const images = idea.attachments.filter((a) => a.kind === "image");

  const setCover = async (attachment: Attachment | null) => {
    setBusy(true);
    try {
      await api.updateIdea(idea.id, { coverImage: attachment ? attachment.relPath : "" });
      await onChanged();
      onClose();
      toast({
        title: attachment ? t("Cover updated") : t("Cover removed"),
        variant: "success",
      });
    } catch (e) {
      toast({ title: t("Could not update cover"), description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    setBusy(true);
    try {
      const added = await api.attachmentPickAdd(idea.id);
      const image = added.find((a) => a.kind === "image");
      if (image) {
        await api.updateIdea(idea.id, { coverImage: image.relPath });
        await onChanged();
        onClose();
        toast({ title: t("Cover updated"), variant: "success" });
      } else if (added.length) {
        toast({ title: t("Only image files can be a cover") });
      }
    } catch (e) {
      toast({ title: t("Could not upload image"), description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="default">
        <DialogHeader
          title={t("Cover image")}
          description={t("A cover makes the idea easier to recognise in the gallery and on cards.")}
        />
        <DialogBody className="space-y-3">
          {images.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
              <ImageIcon className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
              <p className="text-[12px] text-muted-foreground">{t("No images attached to this idea yet.")}</p>
              <Button className="mt-3" size="sm" loading={busy} onClick={() => void upload()}>
                <Upload className="h-3.5 w-3.5" /> {t("Upload an image")}
              </Button>
            </div>
          ) : (
            <>
              <div className="grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto">
                {images.map((a) => {
                  const active = idea.coverImage === a.relPath;
                  return (
                    <button
                      key={a.id}
                      onClick={() => void setCover(a)}
                      className={cn(
                        "group relative aspect-[4/3] overflow-hidden rounded-lg border-2 transition-all",
                        active ? "border-primary" : "border-transparent hover:border-border"
                      )}
                    >
                      <img src={assetUrl(a.absPath) ?? ""} alt={a.filename} className="h-full w-full object-cover" />
                      {active ? (
                        <span className="absolute inset-x-0 bottom-0 bg-primary/90 py-0.5 text-center text-[10px] font-semibold text-primary-foreground">
                          {t("Current cover")}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <button
                  onClick={() => void upload()}
                  disabled={busy}
                  className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-[10.5px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  <ImagePlus className="h-4 w-4" />
                  {t("Upload")}
                </button>
              </div>
              {idea.coverImage ? (
                <Button variant="ghost" size="sm" onClick={() => void setCover(null)}>
                  <Trash2 className="h-3.5 w-3.5" /> {t("Remove cover")}
                </Button>
              ) : null}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
