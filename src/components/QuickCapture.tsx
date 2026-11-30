import * as React from "react";
import { Command, CornerDownLeft, Hash, X } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { cn, detectDirection } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Input, Textarea } from "@/components/ui/inputs";
import { t } from "@/lib/i18n";

export function QuickCapture({ inline }: { inline?: boolean } = {}) {
  const { quickCaptureOpen, setQuickCapture, folders, tags, settings, toast } = useApp();
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [folderId, setFolderId] = React.useState<string>("");
  const [tagInput, setTagInput] = React.useState("");
  const [tagList, setTagList] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const titleRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (quickCaptureOpen || inline) {
      setTitle("");
      setDescription("");
      setTagInput("");
      setTagList([]);
      setFolderId("");
      setTimeout(() => titleRef.current?.focus(), 60);
    }
  }, [quickCaptureOpen, inline]);

  const reset = () => {
    setTitle("");
    setDescription("");
    setTagInput("");
    setTagList([]);
    setFolderId("");
  };

  const addTag = (raw: string) => {
    const name = raw.trim().replace(/^#/, "");
    if (!name) return;
    if (!tagList.some((t) => t.toLowerCase() === name.toLowerCase())) {
      setTagList([...tagList, name]);
    }
    setTagInput("");
  };

  const save = async (andNew = false) => {
    if (!title.trim() && !description.trim()) {
      toast({ title: "Write something first", description: "A title is enough to save an idea." });
      return;
    }
    setSaving(true);
    try {
      const idea = await api.createIdea({
        title: title.trim() || description.trim().split("\n")[0].slice(0, 80) || "Quick idea",
        description: description.trim(),
        folderId: folderId || null,
        status: settings.defaultStatus ?? "inbox",
        tags: tagList.length ? tagList : null,
      });
      await useApp.getState().refreshMeta();
      await useApp.getState().refreshList();
      toast({
        title: "Saved to your vault",
        description: idea.title,
        variant: "success",
        action: {
          label: "Open idea",
          onClick: () => {
            void useApp.getState().openIdea(idea.id);
          },
        },
      });
      reset();
      if (andNew) {
        titleRef.current?.focus();
      } else if (!inline) {
        setQuickCapture(false);
      }
    } catch (e) {
      toast({ title: "Could not save", description: errorMessage(e), variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void save(false);
    }
    if (e.key === "Escape" && !inline) {
      setQuickCapture(false);
    }
  };

  const body = (
    <div className="flex flex-col gap-2.5 p-4" onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary-soft text-primary">
          <Command className="h-3.5 w-3.5" />
        </span>
        <span className="text-[12px] font-semibold text-foreground">{t("Quick capture")}</span>
        <span className="text-[10.5px] text-muted-foreground">{t("Ctrl + Enter to save")}</span>
        {!inline ? (
          <button
            onClick={() => setQuickCapture(false)}
            className="ml-auto rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={t("Close")}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <input
        ref={titleRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        dir={detectDirection(title)}
        placeholder={t("What is the idea?")}
        className="w-full border-0 bg-transparent p-0 text-[17px] font-semibold tracking-[-0.01em] text-foreground outline-none placeholder:text-muted-foreground/45"
        maxLength={200}
      />
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        dir={detectDirection(description)}
        placeholder={t("Optional — a sentence or two. Persian, English, both.")}
        rows={3}
        className="min-h-[64px] border-0 bg-surface-muted/60 px-2.5 py-2 text-[12.5px]"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={folderId}
          onChange={(e) => setFolderId(e.target.value)}
          className="h-7 rounded-md border border-input bg-surface px-1.5 text-[11px] text-foreground"
        >
          <option value="">{t("Inbox · top level")}</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.path || f.name}
            </option>
          ))}
        </select>
        {tagList.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-secondary-foreground"
          >
            #{t}
            <button onClick={() => setTagList(tagList.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
              <X className="h-2.5 w-2.5 opacity-60 hover:opacity-100" />
            </button>
          </span>
        ))}
        <div className="relative">
          <Hash className="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag(tagInput);
              }
              if (e.key === "Backspace" && !tagInput && tagList.length) {
                setTagList(tagList.slice(0, -1));
              }
            }}
            list="capture-tags"
            placeholder={t("tag")}
            className="h-7 w-24 pl-6 text-[11px]"
          />
          <datalist id="capture-tags">
            {tags.map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-2.5">
        <span className="text-[10.5px] text-muted-foreground">
          {t("Saved as Markdown in")}<span className="font-medium text-foreground/80">{settings.vaultPath || "your vault"}</span>
        </span>
        <div className="flex gap-1.5">
          <button
            onClick={() => void save(true)}
            disabled={saving}
            className="rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            {t("Save & another")}</button>
          <button
            onClick={() => void save(false)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-[11.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            <CornerDownLeft className="h-3 w-3" />
            {saving ? t("Saving…") : t("Save idea")}
          </button>
        </div>
      </div>
    </div>
  );

  if (inline) {
    return <div className="overflow-hidden rounded-xl border border-border bg-popover shadow-card">{body}</div>;
  }

  return (
    <Dialog open={quickCaptureOpen} onOpenChange={setQuickCapture}>
      <DialogContent
        showClose={false}
        size="default"
        className={cn("max-w-[560px] overflow-hidden p-0")}
      >
        {body}
      </DialogContent>
    </Dialog>
  );
}
