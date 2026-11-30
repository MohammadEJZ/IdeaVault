import * as React from "react";
import { FolderClosed, Image as ImageIcon, Paperclip, Star } from "lucide-react";
import type { IdeaSummary } from "@/lib/types";
import { useApp } from "@/store/useApp";
import { assetUrl, cn, detectDirection, relativeTime, vaultAbs } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/misc";

/** Large visual card: the idea as an image, with a generated gradient when it has no cover. */
export function GalleryCard({ idea, onOpen }: { idea: IdeaSummary; onOpen: () => void }) {
  const vaultPath = useApp((s) => s.boot?.vault.path ?? "");
  const cover = idea.coverImage ? assetUrl(vaultAbs(vaultPath, idea.coverImage)) : null;
  const hue = hashHue(idea.title);
  const [failed, setFailed] = React.useState(false);

  return (
    <button
      onClick={onOpen}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/ideavault-ideas", JSON.stringify([idea.id]));
        e.dataTransfer.effectAllowed = "move";
      }}
      className="group relative block w-full overflow-hidden rounded-xl border border-border bg-card text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lifted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        {cover && !failed ? (
          <img
            src={cover}
            alt=""
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{
              background: `linear-gradient(135deg, hsl(${hue} 45% 22%), hsl(${(hue + 40) % 360} 50% 14%))`,
            }}
          >
            <span className="text-[34px] font-semibold text-white/25">
              {idea.title.trim().charAt(0).toUpperCase()}
            </span>
            <ImageIcon className="absolute right-2 top-2 h-3.5 w-3.5 text-white/25" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90" />

        <div className="absolute inset-x-0 bottom-0 p-3">
          <div className="flex items-center gap-1.5">
            <StatusBadge status={idea.status} />
            {idea.isSample ? (
              <span className="rounded bg-white/15 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-white/80">
                Demo
              </span>
            ) : null}
            {idea.favorite ? <Star className="h-3 w-3 fill-amber text-amber" /> : null}
          </div>
          <h3
            dir={detectDirection(idea.title)}
            className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-white"
          >
            {idea.title}
          </h3>
          {idea.excerpt ? (
            <p
              dir={detectDirection(idea.excerpt)}
              className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-white/60"
            >
              {idea.excerpt}
            </p>
          ) : null}
          <div className="mt-1.5 flex items-center gap-2 text-[9.5px] text-white/50">
            {idea.folderPath ? (
              <span className="flex min-w-0 items-center gap-1">
                <FolderClosed className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{idea.folderPath}</span>
              </span>
            ) : null}
            {idea.attachmentCount > 0 ? (
              <span className="flex shrink-0 items-center gap-0.5">
                <Paperclip className="h-2.5 w-2.5" /> {idea.attachmentCount}
              </span>
            ) : null}
            <span className="ml-auto shrink-0 tabular-nums">{relativeTime(idea.updatedAt)}</span>
          </div>
        </div>
      </div>
      {idea.tags.length ? (
        <div className="flex flex-wrap gap-1 px-3 py-2">
          {idea.tags.slice(0, 3).map((tag) => (
            <span
              key={tag.id}
              className={cn("rounded px-1.5 py-0.5 text-[9.5px] font-medium")}
              style={tag.color ? { backgroundColor: `${tag.color}1f`, color: tag.color } : undefined}
            >
              {tag.name}
            </span>
          ))}
        </div>
      ) : null}
    </button>
  );
}

function hashHue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}
