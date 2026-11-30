import * as React from "react";
import { cn } from "@/lib/utils";
import { STATUSES, type Status } from "@/lib/types";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { useApp } from "@/store/useApp";
import { statusLabel, t } from "@/lib/i18n";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "outline" | "primary" | "amber" | "success" | "muted" | "destructive";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold leading-[1.4]",
        variant === "default" && "bg-secondary text-secondary-foreground",
        variant === "outline" && "border border-border text-muted-foreground",
        variant === "primary" && "bg-primary-soft text-primary",
        variant === "amber" && "bg-amber-soft text-amber",
        variant === "success" && "bg-success-soft text-success",
        variant === "muted" && "bg-muted text-muted-foreground",
        variant === "destructive" && "bg-destructive-soft text-destructive",
        className
      )}
      {...props}
    />
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("kbd", className)}>{children}</kbd>;
}

export function Separator({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-border", className)} />;
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  const meta = STATUSES.find((s) => s.value === status);
  return (
    <span
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", meta?.dot ?? "bg-slate-400", className)}
      aria-hidden
    />
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const meta = STATUSES.find((s) => s.value === status);
  const tone: Record<Status, string> = {
    inbox: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
    exploring: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    planned: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    in_progress: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    on_hold: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    completed: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    archived: "bg-slate-500/10 text-slate-500",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold leading-[1.4]",
        tone[status]
      )}
    >
      <StatusDot status={status} />
      {statusLabel(status)}
    </span>
  );
}

export function TagChip({
  name,
  color,
  onClick,
  onRemove,
  className,
  size = "default",
}: {
  name: string;
  color?: string | null;
  onClick?: (e: React.MouseEvent) => void;
  onRemove?: () => void;
  className?: string;
  size?: "default" | "sm";
}) {
  const style = color ? { backgroundColor: `${color}1f`, color } : undefined;
  return (
    <span
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick(e);
            }
          : undefined
      }
      style={style}
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-medium",
        !color && "bg-secondary text-secondary-foreground",
        onClick && "cursor-pointer hover:brightness-95",
        size === "sm" && "text-[10px] px-1.5 py-0",
        className
      )}
      title={name}
    >
      <span className="truncate">{name}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="rounded-full p-[1px] opacity-60 hover:bg-black/10 hover:opacity-100"
          aria-label={`Remove ${name}`}
        >
          <X className="h-2.5 w-2.5" />
        </button>
      ) : null}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-8 py-14 text-center animate-fade-up",
        className
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground shadow-xs">
        {icon}
      </div>
      <h3 className="text-[14.5px] font-semibold text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-muted", className)}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/25 to-transparent dark:via-white/5" />
    </div>
  );
}

export function Toaster() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            "pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-popover p-3 shadow-popover animate-fade-up",
            toast.variant === "error" ? "border-destructive/30" : "border-border"
          )}
        >
          <span className="mt-[1px]">
            {toast.variant === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-success" />
            ) : toast.variant === "error" ? (
              <AlertCircle className="h-4 w-4 text-destructive" />
            ) : (
              <Info className="h-4 w-4 text-primary" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-semibold leading-snug text-foreground">{t(toast.title)}</p>
            {toast.description ? (
              <p className="mt-0.5 break-words text-[11.5px] leading-relaxed text-muted-foreground">
                {t(toast.description)}
              </p>
            ) : null}
            {toast.action ? (
              <button
                onClick={() => {
                  toast.action?.onClick();
                  dismissToast(toast.id);
                }}
                className="mt-1.5 text-[11.5px] font-semibold text-primary hover:underline"
              >
                {t(toast.action.label)}
              </button>
            ) : null}
          </div>
          <button
            onClick={() => dismissToast(toast.id)}
            className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SectionHeader({
  title,
  action,
  subtitle,
}: {
  title: string;
  action?: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[11.5px] text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function InfoRow({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2.5", className)}>
      <span className="shrink-0 text-[12px] text-muted-foreground">{label}</span>
      <span className="min-w-0 break-all text-right text-[12px] font-medium text-foreground">
        {children}
      </span>
    </div>
  );
}
