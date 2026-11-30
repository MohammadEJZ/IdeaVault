import * as React from "react";
import { Plus, Tag as TagIcon, X } from "lucide-react";
import type { Tag } from "@/lib/types";
import { Input } from "@/components/ui/inputs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { TAG_COLORS } from "@/components/layout/colors";
import { t } from "@/lib/i18n";

export function TagPicker({
  tags,
  selected,
  onChange,
}: {
  tags: Tag[];
  selected: Tag[];
  onChange: (names: string[]) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const names = selected.map((t) => t.name);
  const filtered = tags.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  const canCreate =
    query.trim().length > 0 &&
    !tags.some((t) => t.name.toLowerCase() === query.trim().toLowerCase()) &&
    !names.some((n) => n.toLowerCase() === query.trim().toLowerCase());

  const toggle = (name: string) => {
    if (names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      onChange(names.filter((n) => n.toLowerCase() !== name.toLowerCase()));
    } else {
      onChange([...names, name]);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      {selected.map((t) => (
        <span
          key={t.id}
          className="group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium"
          style={t.color ? { backgroundColor: `${t.color}1f`, color: t.color } : undefined}
        >
          {!t.color ? <span className="rounded bg-secondary px-1.5 py-0.5">{t.name}</span> : t.name}
          <button
            onClick={() => toggle(t.name)}
            className="opacity-50 hover:opacity-100"
            aria-label={`Remove ${t.name}`}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">
            <Plus className="h-2.5 w-2.5" /> {t("Tag")}</button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Find or create a tag…")}
            className="h-7 text-[12px]"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCreate) {
                onChange([...names, query.trim()]);
                setQuery("");
              }
            }}
          />
          <div className="mt-1.5 max-h-52 overflow-y-auto">
            {canCreate ? (
              <button
                onClick={() => {
                  onChange([...names, query.trim()]);
                  setQuery("");
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-accent"
              >
                <Plus className="h-3 w-3 text-primary" /> {t("Create “{name}”", { name: query.trim() })}
              </button>
            ) : null}
            {filtered.map((t) => {
              const active = names.some((n) => n.toLowerCase() === t.name.toLowerCase());
              return (
                <button
                  key={t.id}
                  onClick={() => toggle(t.name)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors hover:bg-accent",
                    active && "bg-primary-soft/60"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.color || TAG_COLORS[tags.indexOf(t) % TAG_COLORS.length] }}
                  />
                  <span className="flex-1 truncate">{t.name}</span>
                  <span className="text-[10px] text-muted-foreground">{t.count}</span>
                </button>
              );
            })}
            {!filtered.length && !canCreate ? (
              <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                {query ? "No matching tag" : "No tags yet — type to create one"}
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {selected.length === 0 ? null : (
        <span className="ml-1 flex items-center gap-1 text-[10px] text-muted-foreground">
          <TagIcon className="h-2.5 w-2.5" />
        </span>
      )}
    </div>
  );
}
