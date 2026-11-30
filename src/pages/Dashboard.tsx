import * as React from "react";
import {
  ArrowRight,
  Clock3,
  FolderClosed,
  Inbox,
  Lightbulb,
  Plus,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { assetUrl, cn, relativeTime, vaultAbs } from "@/lib/utils";
import type { DashboardData, IdeaSummary } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { SectionHeader, Skeleton, StatusBadge, TagChip, EmptyState } from "@/components/ui/misc";
import { NewIdeaDialog } from "@/components/dialogs";
import { t, tn, localeForDate } from "@/lib/i18n";

export function Dashboard() {
  const { boot, counts, navigate, openIdea, toast } = useApp();
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [newIdea, setNewIdea] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const d = await api.dashboard();
      setData(d);
    } catch (e) {
      toast({ title: "Could not load dashboard", description: errorMessage(e), variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Still awake?" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const seedSamples = async () => {
    try {
      const n = await api.seedSamples();
      await Promise.all([useApp.getState().refreshMeta(), useApp.getState().refreshList()]);
      void load();
      toast({ title: "Demo ideas added", description: `${n} sample ideas are marked “Demo”.` });
    } catch (e) {
      toast({ title: "Could not add samples", description: errorMessage(e), variant: "error" });
    }
  };

  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1180px] px-6 py-6">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-[#141B3A] via-[#1A2450] to-[#111735] p-6 text-white shadow-card">
          <div
            className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full opacity-40 blur-3xl"
            style={{ background: "radial-gradient(circle, #4F6BFF 0%, transparent 70%)" }}
          />
          <div className="relative flex flex-wrap items-end justify-between gap-5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                {t(greeting)} · {new Date().toLocaleDateString(localeForDate(), { weekday: "long", month: "long", day: "numeric" })}
              </p>
              <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-[-0.025em]">
                {tn(
                  "Your vault holds {n} idea.",
                  "Your vault holds {n} ideas.",
                  counts.all + counts.archived
                )}
              </h1>
              <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-white/60">
                {counts.inbox > 0
                  ? t("{inbox} waiting in your inbox · {progress} in progress", {
                      inbox: counts.inbox,
                      progress: counts.inProgress,
                    })
                  : t("Capture something new — it takes five seconds.")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => useApp.getState().setQuickCapture(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[13px] font-semibold text-[#141B3A] shadow-sm transition-transform hover:scale-[1.02]"
              >
                <Zap className="h-3.5 w-3.5" /> {t("Quick capture")}</button>
              <button
                onClick={() => setNewIdea(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-white/15"
              >
                <Plus className="h-3.5 w-3.5" /> {t("Full editor")}</button>
            </div>
          </div>

          <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={t("Total ideas")} value={data?.totalIdeas ?? counts.all} onClick={() => void navigate({ view: "browse", scope: "all" })} />
            <Stat label={t("Inbox")} value={counts.inbox} onClick={() => void navigate({ view: "browse", scope: "inbox" })} />
            <Stat label={t("Favorites")} value={counts.favorites} onClick={() => void navigate({ view: "browse", scope: "favorites" })} />
            <Stat label={t("In progress")} value={data?.counts.inProgress ?? 0} onClick={() => void navigate({ view: "browse", scope: "all" })} />
          </div>
        </div>

        {loading ? (
          <div className="mt-6 grid gap-3 lg:grid-cols-2">
            <Skeleton className="h-56" />
            <Skeleton className="h-56" />
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
              <section>
                <SectionHeader
                  title={t("Pick up where you left off")}
                  subtitle={t("Recently updated ideas")}
                  action={
                    <Button variant="ghost" size="sm" onClick={() => void navigate({ view: "browse", scope: "all" })}>
                      {t("All ideas")}<ArrowRight className="rtl-swap h-3 w-3" />
                    </Button>
                  }
                />
                {data?.recent.length ? (
                  <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
                    {data.recent.map((idea, i) => (
                      <button
                        key={idea.id}
                        onClick={() => void openIdea(idea.id)}
                        className={cn(
                          "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-accent/60",
                          i > 0 && "border-t border-border"
                        )}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                          <Lightbulb className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium text-foreground">{idea.title}</span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {idea.folderPath || "Top level"} · {relativeTime(idea.updatedAt)}
                          </span>
                        </span>
                        <StatusBadge status={idea.status} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={<Lightbulb className="h-5 w-5" />}
                    title={t("Your vault is empty")}
                    description={t("Start with one idea. Or load a few demo ideas to see how everything fits together — you can remove them in one click later.")}
                    action={
                      <div className="flex gap-2">
                        <Button onClick={() => setNewIdea(true)}>
                          <Plus className="h-3.5 w-3.5" /> {t("Create an idea")}</Button>
                        <Button variant="outline" onClick={() => void seedSamples()}>
                          <Sparkles className="h-3.5 w-3.5" /> {t("Add demo ideas")}</Button>
                      </div>
                    }
                  />
                )}
              </section>

              <div className="flex flex-col gap-5">
                <section>
                  <SectionHeader
                    title={t("Inbox")}
                    subtitle={t("Unsorted captures")}
                    action={
                      <Button variant="ghost" size="sm" onClick={() => void navigate({ view: "browse", scope: "inbox" })}>
                        {t("Open")}<ArrowRight className="rtl-swap h-3 w-3" />
                      </Button>
                    }
                  />
                  {data?.inbox.length ? (
                    <div className="space-y-1.5">
                      {data.inbox.slice(0, 4).map((idea) => (
                        <MiniRow key={idea.id} idea={idea} onClick={() => void openIdea(idea.id)} icon={<Inbox className="h-3.5 w-3.5 text-sky-500" />} />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border px-3.5 py-5 text-center text-[11.5px] text-muted-foreground">
                      {t("Inbox is clear. Nice.")}</p>
                  )}
                </section>

                <section>
                  <SectionHeader
                    title={t("Favorites")}
                    subtitle={t("Starred ideas")}
                    action={
                      <Button variant="ghost" size="sm" onClick={() => void navigate({ view: "browse", scope: "favorites" })}>
                        {t("Open")}<ArrowRight className="rtl-swap h-3 w-3" />
                      </Button>
                    }
                  />
                  {data?.favorites.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.favorites.slice(0, 6).map((idea) => (
                        <button
                          key={idea.id}
                          onClick={() => void openIdea(idea.id)}
                          className="flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1 text-[11.5px] font-medium text-foreground shadow-xs transition-colors hover:border-amber/40 hover:bg-amber-soft/40"
                        >
                          <Star className="h-3 w-3 shrink-0 fill-amber text-amber" />
                          <span className="truncate">{idea.title}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border px-3.5 py-5 text-center text-[11.5px] text-muted-foreground">
                      {t("Star an idea to pin it here.")}</p>
                  )}
                </section>
              </div>
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              <section>
                <SectionHeader title={t("In progress")} subtitle={t("Actively being built")} />
                {data?.inProgress.length ? (
                  <div className="space-y-1.5">
                    {data.inProgress.map((idea) => (
                      <MiniRow
                        key={idea.id}
                        idea={idea}
                        onClick={() => void openIdea(idea.id)}
                        icon={<Clock3 className="h-3.5 w-3.5 text-amber" />}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-border px-3.5 py-5 text-center text-[11.5px] text-muted-foreground">
                    {t("Set an idea’s status to “In progress” to track it here.")}</p>
                )}
              </section>

              <section>
                <SectionHeader
                  title={t("Folders")}
                  subtitle={t("Your structure")}
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void navigate({ view: "browse", scope: "all", folderId: null })}
                    >
                      {t("Browse")}</Button>
                  }
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {data?.folders.length ? (
                    data.folders.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => void navigate({ view: "browse", scope: "all", folderId: f.id })}
                        className="group flex items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-2 text-left shadow-xs transition-all hover:-translate-y-px hover:shadow-card"
                      >
                        <FolderClosed className="h-3.5 w-3.5 shrink-0" style={{ color: f.color || "#4F6BFF" }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-medium text-foreground">{f.name}</span>
                          <span className="block text-[10px] text-muted-foreground">{f.totalCount} {t("ideas")}</span>
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="col-span-2 rounded-xl border border-dashed border-border px-3.5 py-5 text-center text-[11.5px] text-muted-foreground">
                      {t("No folders yet — create one from the sidebar.")}</p>
                  )}
                </div>
              </section>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/50 px-4 py-3">
              <div className="text-[11.5px] text-muted-foreground">
                {t("Vault:")}<span className="font-medium text-foreground">{boot?.vault.path}</span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void api.openPath(boot?.vault.path ?? "").catch(() => toast({ title: "Could not open folder", variant: "error" }))}
                >
                  {t("Open vault folder")}</Button>
                <Button variant="outline" size="sm" onClick={() => void navigate({ view: "settings", settingsTab: "github" })}>
                  {t("Back up to GitHub")}</Button>
              </div>
            </div>
          </>
        )}
      </div>
      <NewIdeaDialog open={newIdea} onOpenChange={setNewIdea} />
    </div>
  );
}

function Stat({ label, value, onClick }: { label: string; value: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left transition-colors hover:border-white/20 hover:bg-white/10"
    >
      <div className="text-[19px] font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-1 text-[10.5px] font-medium uppercase tracking-wide text-white/50">{label}</div>
    </button>
  );
}

function MiniRow({ idea, onClick, icon }: { idea: IdeaSummary; onClick: () => void; icon: React.ReactNode }) {
  const vaultPath = useApp((s) => s.boot?.vault.path ?? "");
  const cover = idea.coverImage ? assetUrl(vaultAbs(vaultPath, idea.coverImage)) : null;
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-left shadow-xs transition-all hover:-translate-y-px hover:shadow-card"
    >
      {cover ? (
        <img src={cover} alt="" className="h-7 w-7 shrink-0 rounded-md object-cover" />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-muted">{icon}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-medium text-foreground">{idea.title}</span>
        <span className="block truncate text-[10.5px] text-muted-foreground">{relativeTime(idea.updatedAt)}</span>
      </span>
      {idea.tags.slice(0, 1).map((t) => (
        <TagChip key={t.id} name={t.name} color={t.color} size="sm" />
      ))}
    </button>
  );
}
