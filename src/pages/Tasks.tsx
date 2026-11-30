import * as React from "react";
import {
  Archive,
  AlertCircle,
  CalendarClock,
  Check,
  ChevronRight,
  CircleDashed,
  Filter,
  FolderClosed,
  Kanban as KanbanIcon,
  Lightbulb,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import type { IdeaList, Task, TaskBoard, TaskInput, TaskStatus } from "@/lib/types";
import { PRIORITY_LABELS, TASK_STATUSES, TASK_TRANSITIONS } from "@/lib/types";
import { cn, detectDirection, formatDate } from "@/lib/utils";
import { localeForDate, t, tn } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/inputs";
import { Badge, EmptyState, Skeleton } from "@/components/ui/misc";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { ConfirmDialog } from "@/components/dialogs";

const STATUS_TONE: Record<TaskStatus, { dot: string; soft: string; text: string }> = {
  backlog: { dot: "bg-slate-400", soft: "bg-slate-500/8", text: "text-slate-600 dark:text-slate-300" },
  todo: { dot: "bg-indigo-500", soft: "bg-indigo-500/8", text: "text-indigo-600 dark:text-indigo-400" },
  doing: { dot: "bg-amber-500", soft: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400" },
  blocked: { dot: "bg-rose-500", soft: "bg-rose-500/8", text: "text-rose-600 dark:text-rose-400" },
  done: { dot: "bg-emerald-500", soft: "bg-emerald-500/8", text: "text-emerald-600 dark:text-emerald-400" },
};

export function TasksPage() {
  const { folders, toast } = useApp();
  const [board, setBoard] = React.useState<TaskBoard | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [query, setQuery] = React.useState("");
  const [folderId, setFolderId] = React.useState<string>("");
  const [showArchived, setShowArchived] = React.useState(false);
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [dialog, setDialog] = React.useState<{ open: boolean; task?: Task; status?: TaskStatus; ideaId?: string }>({
    open: false,
  });
  const [confirmDelete, setConfirmDelete] = React.useState<Task | null>(null);
  const [dragOver, setDragOver] = React.useState<TaskStatus | null>(null);

  const load = React.useCallback(async () => {
    try {
      const res = await api.taskBoard({
        search: query.trim() || null,
        folderId: folderId || null,
        includeDone: true,
        archivedOnly: showArchived,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
      });
      setBoard(res);
    } catch (e) {
      toast({ title: t("Could not load tasks"), description: errorMessage(e), variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [query, folderId, showArchived, dateFrom, dateTo, toast]);

  React.useEffect(() => {
    const timer = setTimeout(() => void load(), 180);
    return () => clearTimeout(timer);
  }, [load]);

  React.useEffect(() => {
    let off: (() => void) | undefined;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        off = await listen("tasks:changed", () => void load());
      } catch {
        /* not in Tauri */
      }
    })();
    return () => off?.();
  }, [load]);

  const move = async (task: Task, to: TaskStatus) => {
    if (task.status === to) return;
    if (!TASK_TRANSITIONS[task.status].includes(to)) {
      toast({
        title: t("This task cannot move there yet"),
        description: t("Follow the workflow: {path}", {
          path: TASK_TRANSITIONS[task.status].map((s) => t(labelOf(s))).join(" · "),
        }),
      });
      return;
    }
    try {
      await api.taskMove(task.id, to);
      await load();
      if (to === "done") toast({ title: t("Task completed"), variant: "success" });
    } catch (e) {
      toast({ title: t("Could not move task"), description: errorMessage(e), variant: "error" });
    }
  };

  const archive = async (task: Task, archived: boolean) => {
    try {
      await api.taskArchive(task.id, archived);
      await load();
      toast({ title: archived ? t("Task archived") : t("Task restored") });
    } catch (e) {
      toast({ title: t("Could not archive"), description: errorMessage(e), variant: "error" });
    }
  };

  const tasks = board?.tasks ?? [];
  const byStatus = (s: TaskStatus) => tasks.filter((x) => x.status === s);

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border bg-background/80 px-6 pb-3 pt-4 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.02em]">
              <KanbanIcon className="h-4 w-4 text-primary" />
              {t("Tasks")}
            </h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {t("A workflow from idea to done — every task can be linked to an idea and a folder.")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {board && board.counts.overdue > 0 ? (
              <Badge variant="destructive" className="h-6">
                <AlertCircle className="h-3 w-3" /> {board.counts.overdue} {t("overdue")}
              </Badge>
            ) : null}
            <Button size="sm" onClick={() => setDialog({ open: true, status: "backlog" })}>
              <Plus className="h-3.5 w-3.5" /> {t("New task")}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search tasks…")}
              className="h-8 pl-8 text-[12.5px]"
            />
          </div>
          <select
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            className="h-8 rounded-lg border border-input bg-surface px-2 text-[12px]"
          >
            <option value="">{t("All folders")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.path || f.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label={t("From date")}
            className="h-8 rounded-lg border border-input bg-surface px-1.5 text-[11px]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label={t("To date")}
            className="h-8 rounded-lg border border-input bg-surface px-1.5 text-[11px]"
          />
          <button
            onClick={() => setShowArchived((v) => !v)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] font-medium transition-colors",
              showArchived
                ? "border-primary/40 bg-primary-soft text-primary"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            )}
          >
            <Archive className="h-3 w-3" />
            {showArchived ? t("Back to board") : t("Archived")}
          </button>
          <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-0.5 text-[11px] text-muted-foreground">
            {TASK_STATUSES.map((s, i) => (
              <React.Fragment key={s.value}>
                {i > 0 ? <ChevronRight className="rtl-swap h-3 w-3 opacity-40" /> : null}
                <span className="px-1">{t(labelOf(s.value))}</span>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-4 py-4">
        {loading ? (
          <div className="flex gap-3">
            {TASK_STATUSES.map((s) => (
              <Skeleton key={s.value} className="h-64 w-[260px] shrink-0" />
            ))}
          </div>
        ) : showArchived ? (
          <div className="mx-auto max-w-3xl space-y-1.5">
            {tasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-[12px] text-muted-foreground">
                {t("No archived tasks in this range.")}
              </p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                  <Archive className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-medium">{task.title}</span>
                    <span className="block text-[10px] text-muted-foreground">
                      {t(labelOf(task.status))}
                      {task.dueAt ? ` · ${formatDate(task.dueAt)}` : ""}
                      {task.ideaTitle ? ` · ${task.ideaTitle}` : ""}
                    </span>
                  </span>
                  <Button variant="outline" size="xs" onClick={() => void archive(task, false)}>
                    {t("Restore")}
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setConfirmDelete(task)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={<KanbanIcon className="h-5 w-5" />}
            title={t("No tasks yet")}
            description={t("Tasks turn an idea into something you can actually finish. Create one and link it to an idea.")}
            action={
              <div className="flex gap-2">
                <Button onClick={() => setDialog({ open: true, status: "backlog" })}>
                  <Plus className="h-3.5 w-3.5" /> {t("New task")}
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      const n = await api.taskSeedDemo();
                      await load();
                      toast({ title: n ? t("Example tasks added") : t("Nothing to seed") });
                    } catch (e) {
                      toast({ title: t("Could not add examples"), description: errorMessage(e), variant: "error" });
                    }
                  }}
                >
                  {t("Add examples")}
                </Button>
              </div>
            }
            className="mx-2"
          />
        ) : (
          <div className="flex h-full gap-3">
            {TASK_STATUSES.map((column) => {
              const items = byStatus(column.value);
              const tone = STATUS_TONE[column.value];
              return (
                <section
                  key={column.value}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(column.value);
                  }}
                  onDragLeave={() => setDragOver((s) => (s === column.value ? null : s))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const id = e.dataTransfer.getData("application/ideavault-task");
                    const task = tasks.find((x) => x.id === id);
                    if (task) void move(task, column.value);
                  }}
                  className={cn(
                    "flex w-[272px] shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-muted/40 transition-colors",
                    dragOver === column.value && "border-primary/50 bg-primary-soft/30"
                  )}
                >
                  <header className="flex items-center gap-1.5 border-b border-border px-3 py-2">
                    <span className={cn("h-2 w-2 rounded-full", tone.dot)} />
                    <span className="text-[12px] font-semibold">{t(labelOf(column.value))}</span>
                    <span className="text-[10.5px] tabular-nums text-muted-foreground">{items.length}</span>
                    <Tooltip label={t("Add task")}>
                      <button
                        onClick={() => setDialog({ open: true, status: column.value })}
                        className="ml-auto rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        aria-label={t("Add task")}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  </header>
                  <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
                    {items.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-2 py-4 text-center text-[10.5px] text-muted-foreground">
                        {t("Drop a task here")}
                      </p>
                    ) : (
                      items.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onOpen={() => setDialog({ open: true, task })}
                          onDelete={() => setConfirmDelete(task)}
                          onMove={(to) => void move(task, to)}
                          onArchive={() => void archive(task, true)}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {dialog.open ? (
        <TaskDialog
          open
          task={dialog.task}
          initialStatus={dialog.status}
          initialIdeaId={dialog.ideaId}
          onClose={() => setDialog({ open: false })}
          onSaved={async () => {
            await load();
            setDialog({ open: false });
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setConfirmDelete(null)}
          title={t("Delete this task?")}
          description={confirmDelete.title}
          confirmLabel={t("Delete")}
          destructive
          onConfirm={async () => {
            try {
              await api.taskDelete(confirmDelete.id);
              setConfirmDelete(null);
              await load();
              toast({ title: t("Task deleted") });
            } catch (e) {
              toast({ title: t("Could not delete"), description: errorMessage(e), variant: "error" });
            }
          }}
        />
      ) : null}
    </div>
  );
}

export function labelOf(status: TaskStatus): string {
  switch (status) {
    case "backlog":
      return "Backlog";
    case "todo":
      return "To do";
    case "doing":
      return "In progress";
    case "blocked":
      return "Blocked";
    case "done":
      return "Done";
  }
}

function TaskCard({
  task,
  onOpen,
  onDelete,
  onMove,
  onArchive,
  compact,
}: {
  task: Task;
  onOpen: () => void;
  onDelete: () => void;
  onMove: (to: TaskStatus) => void;
  onArchive: () => void;
  compact?: boolean;
}) {
  const overdue =
    task.dueAt && task.status !== "done" && new Date(task.dueAt).getTime() < Date.now();
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/ideavault-task", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className={cn(
        "group cursor-pointer rounded-lg border border-border bg-card p-2.5 shadow-xs transition-all hover:-translate-y-px hover:shadow-card",
        task.status === "done" && "opacity-70"
      )}
    >
      <div className="flex items-start gap-1.5">
        <p
          dir={detectDirection(task.title)}
          className={cn(
            "min-w-0 flex-1 text-[12px] font-medium leading-snug",
            task.status === "done" && "line-through decoration-muted-foreground/50"
          )}
        >
          {task.title}
        </p>
        {task.priority !== "medium" ? (
          <span
            className={cn(
              "mt-0.5 shrink-0 rounded px-1 py-px text-[9px] font-semibold uppercase",
              task.priority === "very_high"
                ? "bg-destructive-soft text-destructive"
                : task.priority === "high"
                  ? "bg-amber-soft text-amber"
                  : task.priority === "very_low"
                    ? "bg-muted text-muted-foreground/70"
                    : "bg-muted text-muted-foreground"
            )}
          >
            {t(PRIORITY_LABELS[task.priority]?.label ?? task.priority)}
          </span>
        ) : null}
      </div>
      {task.description && !compact ? (
        <p dir={detectDirection(task.description)} className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-muted-foreground">
          {task.description}
        </p>
      ) : null}

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
        {task.ideaTitle ? (
          <span className="flex max-w-full items-center gap-1 rounded bg-primary-soft px-1 py-px text-primary">
            <Lightbulb className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{task.ideaTitle}</span>
          </span>
        ) : null}
        {task.folderPath ? (
          <span className="flex items-center gap-1">
            <FolderClosed className="h-2.5 w-2.5" />
            <span className="truncate">{task.folderPath}</span>
          </span>
        ) : null}
        {task.dueAt ? (
          <span className={cn("flex items-center gap-1", overdue && "font-semibold text-destructive")}>
            <CalendarClock className="h-2.5 w-2.5" />
            {formatDate(task.dueAt)}
          </span>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              onClick={(e) => e.stopPropagation()}
              className="ml-auto rounded p-0.5 opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
              aria-label={t("Task actions")}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {TASK_TRANSITIONS[task.status].map((to) => (
              <DropdownMenuItem key={to} onSelect={() => onMove(to)}>
                {to === "done" ? <Check /> : <CircleDashed />} {t(labelOf(to))}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onArchive}>
              <Archive /> {t("Archive")}
            </DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={onDelete}>
              <Trash2 /> {t("Delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function TaskDialog({
  open,
  task,
  initialStatus,
  initialIdeaId,
  onClose,
  onSaved,
}: {
  open: boolean;
  task?: Task;
  initialStatus?: TaskStatus;
  initialIdeaId?: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { folders, toast } = useApp();
  const [title, setTitle] = React.useState(task?.title ?? "");
  const [description, setDescription] = React.useState(task?.description ?? "");
  const [status, setStatus] = React.useState<TaskStatus>(task?.status ?? initialStatus ?? "backlog");
  const [priority, setPriority] = React.useState(task?.priority ?? "medium");
  const [dueAt, setDueAt] = React.useState(toDateInput(task?.dueAt ?? null));
  const [ideaId, setIdeaId] = React.useState(task?.ideaId ?? initialIdeaId ?? "");
  const [folderId, setFolderId] = React.useState(task?.folderId ?? "");
  const [ideas, setIdeas] = React.useState<IdeaList["items"]>([]);
  const [busy, setBusy] = React.useState(false);
  const [ideaQuery, setIdeaQuery] = React.useState("");

  React.useEffect(() => {
    void api
      .listIdeas({ scope: "all", limit: 200, sort: "updated", desc: true })
      .then((r) => setIdeas(r.items))
      .catch(() => undefined);
  }, []);

  const allowed = TASK_STATUSES.filter(
    (s) => !task || s.value === task.status || TASK_TRANSITIONS[task.status].includes(s.value)
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    const input: TaskInput = {
      title: title.trim(),
      description,
      status,
      priority,
      ideaId: ideaId || null,
      clearIdea: !ideaId,
      folderId: folderId || null,
      clearFolder: !folderId,
      dueAt: dueAt ? new Date(`${dueAt}T12:00:00`).toISOString() : null,
    };
    try {
      if (task) await api.taskUpdate(task.id, input);
      else await api.taskCreate(input);
      await onSaved();
      toast({ title: task ? t("Task updated") : t("Task created"), variant: "success" });
    } catch (err) {
      toast({ title: t("Could not save task"), description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const filteredIdeas = ideaQuery.trim()
    ? ideas.filter((i) => i.title.toLowerCase().includes(ideaQuery.trim().toLowerCase()))
    : ideas;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="default">
        <form onSubmit={submit}>
          <DialogHeader
            title={task ? t("Edit task") : t("New task")}
            description={t("Link it to an idea so it shows up in that idea’s page.")}
          />
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("Title")}</Label>
              <Input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("What needs to be done?")}
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("Notes")}</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={t("Optional details")}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("Status")}</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
                >
                  {allowed.map((s) => (
                    <option key={s.value} value={s.value}>
                      {t(labelOf(s.value))}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t("Priority")}</Label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                  className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
                >
                  <option value="very_low">{t("Very low")}</option>
                  <option value="low">{t("Low")}</option>
                  <option value="medium">{t("Medium")}</option>
                  <option value="high">{t("High")}</option>
                  <option value="very_high">{t("Very high")}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("Linked idea")}</Label>
                <select
                  value={ideaId}
                  onChange={(e) => setIdeaId(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
                >
                  <option value="">{t("None")}</option>
                  {filteredIdeas.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
                <Input
                  value={ideaQuery}
                  onChange={(e) => setIdeaQuery(e.target.value)}
                  placeholder={t("Filter ideas…")}
                  className="h-7 text-[11.5px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("Linked folder")}</Label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
                >
                  <option value="">{t("None")}</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.path || f.name}
                    </option>
                  ))}
                </select>
                <div className="space-y-1.5 pt-1">
                  <Label>{t("Due date")}</Label>
                  <Input
                    type="date"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="h-7 text-[11.5px]"
                  />
                </div>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" loading={busy} disabled={!title.trim()}>
              {task ? t("Save") : t("Create task")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Tasks linked to one idea, shown inside the idea editor. */
export function IdeaTasks({ ideaId }: { ideaId: string }) {
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [open, setOpen] = React.useState(false);
  const { toast } = useApp();

  const load = React.useCallback(async () => {
    try {
      const list = await api.taskBoard({ ideaId, includeDone: true });
      setTasks(list.tasks);
    } catch {
      /* ignore */
    }
  }, [ideaId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const advance = async (task: Task, to: TaskStatus) => {
    try {
      await api.taskMove(task.id, to);
      await load();
    } catch (e) {
      toast({ title: t("Could not move task"), description: errorMessage(e), variant: "error" });
    }
  };

  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
          <Check className="h-3 w-3 text-muted-foreground" />
          {t("Tasks")}
          <span className="rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground">{tasks.length}</span>
        </div>
        <Button variant="ghost" size="icon-xs" onClick={() => setOpen(true)} aria-label={t("Add task")}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
      {tasks.length === 0 ? (
        <button
          onClick={() => setOpen(true)}
          className="w-full rounded-lg border border-dashed border-border px-2 py-3 text-center text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
        >
          {t("No tasks linked yet — add one")}
        </button>
      ) : (
        <div className="space-y-1">
          {tasks.map((task) => (
            <div key={task.id} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-muted">
              <button
                onClick={() => void advance(task, task.status === "done" ? "todo" : nextStatus(task.status))}
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  task.status === "done"
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-border hover:border-primary"
                )}
                aria-label={t("Advance task")}
              >
                {task.status === "done" ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
              </button>
              <span
                dir={detectDirection(task.title)}
                className={cn(
                  "min-w-0 flex-1 truncate text-[11.5px]",
                  task.status === "done" && "text-muted-foreground line-through"
                )}
              >
                {task.title}
              </span>
              <span className="shrink-0 text-[9.5px] text-muted-foreground">
                {t(labelOf(task.status))}
              </span>
            </div>
          ))}
        </div>
      )}

      {open ? (
        <TaskDialog
          open
          initialIdeaId={ideaId}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false);
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

function nextStatus(status: TaskStatus): TaskStatus {
  const map: Record<TaskStatus, TaskStatus> = {
    backlog: "todo",
    todo: "doing",
    doing: "done",
    blocked: "doing",
    done: "todo",
  };
  return map[status];
}

export { tn, localeForDate };
