import * as React from "react";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  Github,
  HardDrive,
  Info,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Save,
  Settings2,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Lock,
  GitBranch,
  History,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { cn, formatBytes, relativeTime } from "@/lib/utils";
import type { BackupEntry, CommitEntry, GitStatus, GithubAccount, GithubRepo, VaultInfo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Switch } from "@/components/ui/inputs";
import { Badge, InfoRow, SectionHeader, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/dialogs";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/overlays";
import markSvg from "@/assets/mark.svg?raw";
import { LANGS, t } from "@/lib/i18n";
import { AboutTab } from "@/components/settings/AboutTab";

const TABS = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "editor", label: "Editor", icon: Save },
  { id: "storage", label: "Storage & backup", icon: HardDrive },
  { id: "github", label: "GitHub", icon: Github },
  { id: "about", label: "About", icon: Info },
] as const;

export function SettingsPage() {
  const { nav, navigate, settings, updateSettings, boot, toast } = useApp();
  const tab = nav.settingsTab ?? "general";

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="border-b border-border px-6 pb-0 pt-4">
        <h1 className="text-[19px] font-semibold tracking-[-0.02em]">{t("Settings")}</h1>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {t("Everything stays on this computer unless you connect GitHub yourself.")}</p>
        <div className="mt-3 flex gap-1 overflow-x-auto scrollbar-none">
          {TABS.map((tabItem) => {
            const Icon = tabItem.icon;
            return (
              <button
                key={tabItem.id}
                onClick={() => void navigate({ view: "settings", settingsTab: tabItem.id }, { replace: true })}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 text-[12.5px] font-medium transition-colors",
                  tab === tabItem.id
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(tabItem.label)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[720px] px-6 py-6">
          {tab === "general" ? <GeneralTab /> : null}
          {tab === "appearance" ? <AppearanceTab /> : null}
          {tab === "editor" ? <EditorTab /> : null}
          {tab === "storage" ? <StorageTab /> : null}
          {tab === "github" ? <GithubTab /> : null}
          {tab === "about" ? <AboutTab /> : null}

          <div className="mt-6 rounded-xl border border-dashed border-border px-4 py-3 text-[11px] text-muted-foreground">
            {t("IdeaVault")}{boot?.appVersion} {t("· schema v")}{boot?.vault.schemaVersion} ·{" "}
            {settings.vaultPath}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ general */

function GeneralTab() {
  const { settings, updateSettings } = useApp();
  return (
    <div className="space-y-6">
      <Card title={t("Language")} description={t("Applied immediately. The interface flips to right-to-left for Persian and Arabic; your content always keeps its own direction.")}>
        <div className="grid grid-cols-3 gap-2">
          {LANGS.map((l) => (
            <button
              key={l.id}
              onClick={() => void updateSettings({ language: l.id })}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border px-2 py-3 transition-all",
                settings.language === l.id
                  ? "border-primary/50 bg-primary-soft/60 shadow-xs"
                  : "border-border hover:border-border/80 hover:bg-surface-muted"
              )}
              lang={l.id}
              dir={l.dir}
            >
              <span className="text-[14px] font-semibold">{l.native}</span>
              <span className="text-[10.5px] text-muted-foreground">{l.english}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card title={t("Startup")} description={t("Where IdeaVault takes you when it opens.")}>
        <Field label={t("Startup page")}>
          <Select
            value={settings.startupPage}
            onChange={(v) => void updateSettings({ startupPage: v })}
            options={[
              { value: "dashboard", label: "Dashboard" },
              { value: "all", label: "All ideas" },
              { value: "inbox", label: "Inbox" },
              { value: "favorites", label: "Favorites" },
              { value: "recent", label: "Recently updated" },
            ]}
          />
        </Field>
        <Field label={t("Default view")}>
          <Select
            value={settings.defaultView}
            onChange={(v) => void updateSettings({ defaultView: v as "grid" | "list" | "gallery" })}
            options={[
              { value: "grid", label: "Grid — cards" },
              { value: "list", label: "List — compact rows" },
              { value: "gallery", label: "Gallery — cover images" },
            ]}
          />
        </Field>
        <Field label={t("Default status for new ideas")}>
          <Select
            value={settings.defaultStatus}
            onChange={(v) => void updateSettings({ defaultStatus: v as never })}
            options={[
              { value: "inbox", label: "Inbox" },
              { value: "exploring", label: "Exploring" },
              { value: "planned", label: "Planned" },
            ]}
          />
        </Field>
      </Card>

      <Card title={t("Behaviour")}>
        <ToggleRow
          label={t("Ask before deleting")}
          description={t("Deleting an idea moves it to trash and asks for confirmation first.")}
          checked={settings.confirmDelete}
          onChange={(v) => void updateSettings({ confirmDelete: v })}
        />
        <ToggleRow
          label={t("Relative timestamps")}
          description={t("Show “2h ago” instead of a full date.")}
          checked={settings.showRelativeDates}
          onChange={(v) => void updateSettings({ showRelativeDates: v })}
        />
      </Card>

      <Card title={t("Keyboard shortcuts")} description={t("Every shortcut works anywhere in the app.")}>
        <div className="grid gap-1.5">
          {[
            ["Quick capture", "Ctrl + Shift + Space"],
            ["Command palette / search", "Ctrl + K"],
            ["New idea", "Ctrl + N"],
            ["Save immediately", "Ctrl + S"],
            ["Toggle sidebar", "Ctrl + B"],
            ["Open settings", "Ctrl + ,"],
            ["Go back", "Alt + ←"],
          ].map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[12px] hover:bg-surface-muted">
              <span className="text-foreground/85">{t(label)}</span>
              <span className="kbd h-5 px-1.5">{keys}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* --------------------------------------------------------------- appearance */

function AppearanceTab() {
  const { settings, updateSettings } = useApp();
  const themes = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ] as const;
  return (
    <div className="space-y-6">
      <Card title={t("Theme")} description={t("IdeaVault follows your system by default.")}>
        <div className="grid grid-cols-3 gap-2">
          {themes.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => void updateSettings({ theme: t.id })}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl border p-3 transition-all",
                  settings.theme === t.id
                    ? "border-primary/50 bg-primary-soft/60 shadow-xs"
                    : "border-border hover:border-border/80 hover:bg-surface-muted"
                )}
              >
                <Icon className={cn("h-4 w-4", settings.theme === t.id ? "text-primary" : "text-muted-foreground")} />
                <span className="text-[12px] font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title={t("Cards")} description={t("How much information each idea card shows.")}>
        <Field label={t("Density")}>
          <Select
            value={settings.cardDensity}
            onChange={(v) => void updateSettings({ cardDensity: v as "compact" | "comfortable" })}
            options={[
              { value: "comfortable", label: "Comfortable" },
              { value: "compact", label: "Compact" },
            ]}
          />
        </Field>
        <Field label={t("Sidebar")}>
          <Select
            value={settings.sidebarCollapsed ? "collapsed" : "expanded"}
            onChange={(v) => void updateSettings({ sidebarCollapsed: v === "collapsed" })}
            options={[
              { value: "expanded", label: "Expanded" },
              { value: "collapsed", label: "Collapsed (icons only)" },
            ]}
          />
        </Field>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------- editor */

function EditorTab() {
  const { settings, updateSettings, toast } = useApp();
  return (
    <div className="space-y-6">
      <Card title={t("Writing")}>
        <Field label={t("Default editor mode")}>
          <Select
            value={settings.editorMode}
            onChange={(v) => void updateSettings({ editorMode: v as "rich" | "source" })}
            options={[
              { value: "rich", label: "Rich text" },
              { value: "source", label: "Markdown source" },
            ]}
          />
        </Field>
        <Field label={t("Font size")}>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={12}
              max={22}
              step={1}
              value={settings.editorFontSize}
              onChange={(e) => void updateSettings({ editorFontSize: Number(e.target.value) })}
              className="flex-1 accent-primary"
            />
            <span className="w-10 text-right text-[12px] tabular-nums text-muted-foreground">
              {settings.editorFontSize}{t("px")}</span>
          </div>
        </Field>
        <Field label={t("Font family")}>
          <Select
            value={settings.editorFontFamily}
            onChange={(v) => void updateSettings({ editorFontFamily: v })}
            options={[
              { value: "default", label: "Inter + Vazirmatn (recommended)" },
              { value: "serif", label: "Serif" },
              { value: "mono", label: "Monospace" },
            ]}
          />
        </Field>
      </Card>

      <Card title={t("Saving")}>
        <ToggleRow
          label={t("Autosave")}
          description={t("Save changes automatically about a second after you stop typing.")}
          checked={settings.autosave}
          onChange={(v) => void updateSettings({ autosave: v })}
        />
        <p className="rounded-lg bg-surface-muted px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
          {t("Even with autosave off, IdeaVault saves when you leave the editor, press Ctrl + S, or close the window.")}</p>
      </Card>

      <Card title={t("Right-to-left")} description={t("Automatic per-paragraph direction detection is always on for Persian and Arabic.")}>
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          The interface stays left-to-right; only your content follows its own direction. In the editor
          sidebar you can force LTR or RTL for a document. The Persian-friendly font{" "}
          <span className="font-medium text-foreground">{t("Vazirmatn")}</span> {t("is bundled, so text renders correctly offline.")}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            toast({ title: "Direction check", description: "ایده من این است که یک اپلیکیشن بسازم — mixed with English." });
          }}
        >
          {t("Preview mixed-direction text")}</Button>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ storage */

function StorageTab() {
  const { boot, settings, toast, init } = useApp();
  const [info, setInfo] = React.useState<VaultInfo | null>(null);
  const [backups, setBackups] = React.useState<BackupEntry[]>([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    try {
      const [v, b] = await Promise.all([api.vaultInfo(), api.backupList()]);
      setInfo(v);
      setBackups(b);
    } catch {
      /* ignore */
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      await refresh();
    } catch (e) {
      toast({ title: "Action failed", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card title={t("Vault location")} description={t("Your ideas, attachments and database live in this folder.")}>
        <div className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2 font-mono text-[11.5px] break-all">
          {settings.vaultPath}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void api.openPath(settings.vaultPath)}>
            <FolderOpen className="h-3.5 w-3.5" /> {t("Open folder")}</Button>
          <Button
            variant="outline"
            size="sm"
            loading={busy === "switch"}
            onClick={() =>
              void run("switch", async () => {
                const picked = await api.vaultPickDirectory();
                if (!picked) return;
                if (
                  !window.confirm(
                    "Switch to this folder as your vault?\n\nNothing is deleted — IdeaVault simply opens that folder (creating the vault layout there if needed)."
                  )
                )
                  return;
                await api.vaultSwitch(picked);
                await init();
                toast({ title: "Vault opened", description: picked, variant: "success" });
              })
            }
          >
            <FolderOpen className="h-3.5 w-3.5" /> Change location…
          </Button>
          <Button
            variant="outline"
            size="sm"
            loading={busy === "export"}
            onClick={() =>
              void run("export", async () => {
                const path = await api.vaultExportZip();
                if (path) toast({ title: "Vault exported", description: path, variant: "success" });
              })
            }
          >
            <Download className="h-3.5 w-3.5" /> {t("Export vault (.zip)")}</Button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("Total size")} value={info ? formatBytes(info.totalSize) : "—"} />
          <Stat label={t("Ideas")} value={info ? String(info.ideaCount) : "—"} />
          <Stat label={t("Attachments")} value={info ? String(info.attachmentCount) : "—"} />
          <Stat label={t("Database")} value={info ? formatBytes(info.dbSize) : "—"} />
        </div>
      </Card>

      <Card title={t("Backup")} description={t("A backup is a single .zip with every Markdown idea, attachment and setting.")}>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            loading={busy === "backup"}
            onClick={() =>
              void run("backup", async () => {
                const b = await api.backupCreate("manual");
                toast({ title: "Backup created", description: `${b.name} · ${formatBytes(b.size)}`, variant: "success" });
              })
            }
          >
            <Save className="h-3.5 w-3.5" /> {t("Back up now")}</Button>
          <Button
            variant="outline"
            size="sm"
            loading={busy === "restore-pick"}
            onClick={() =>
              void run("restore-pick", async () => {
                const path = await api.backupChooseFile();
                if (path) setRestoreTarget(path);
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Restore from file…
          </Button>
        </div>
        <div className="mt-1 space-y-1">
          {backups.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
              {t("No backups yet. Create your first one — it takes a second.")}</p>
          ) : (
            backups.slice(0, 8).map((b) => (
              <div key={b.path} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5">
                <Database className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-medium">{b.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatBytes(b.size)} · {relativeTime(b.createdAt)}
                  </div>
                </div>
                <Button variant="ghost" size="xs" onClick={() => setRestoreTarget(b.path)}>
                  {t("Restore")}</Button>
                <Button variant="ghost" size="xs" onClick={() => void api.revealPath(b.path)}>
                  <FolderOpen className="h-3 w-3" />
                </Button>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card title={t("Import & export")} description={t("Move ideas in and out without losing anything.")}>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={busy === "import"}
            onClick={() =>
              void run("import", async () => {
                const n = await api.importMarkdown();
                await init();
                toast({
                  title: n ? `Imported ${n} Markdown file${n === 1 ? "" : "s"}` : "Nothing imported",
                  description: n ? undefined : "No .md files were found in that folder.",
                  variant: n ? "success" : "default",
                });
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> {t("Import Markdown folder")}</Button>
          <Button
            variant="outline"
            size="sm"
            loading={busy === "export-md"}
            onClick={() =>
              void run("export-md", async () => {
                const msg = await api.exportMarkdown();
                if (msg) toast({ title: "Markdown exported", description: msg, variant: "success" });
              })
            }
          >
            <Download className="h-3.5 w-3.5" /> {t("Export Markdown")}</Button>
          <Button
            variant="outline"
            size="sm"
            loading={busy === "rebuild"}
            onClick={() =>
              void run("rebuild", async () => {
                const n = await api.rebuildIndex();
                toast({ title: "Index rebuilt", description: `${n} ideas re-indexed and re-written.`, variant: "success" });
              })
            }
          >
            <RefreshCw className="h-3.5 w-3.5" /> {t("Rebuild index & files")}</Button>
        </div>
      </Card>

      <Card title={t("Demo content")}>
        <p className="text-[11.5px] text-muted-foreground">
          {t("Sample ideas are marked “Demo” everywhere. Removing them never touches ideas you wrote.")}</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void run("seed", async () => {
            const n = await api.seedSamples();
            await init();
            toast({ title: n ? `Added ${n} demo ideas` : "Demo ideas already present" });
          })}>
            <Sparkles className="h-3.5 w-3.5" /> {t("Add demo ideas")}</Button>
          <Button variant="outline" size="sm" onClick={() => void run("clear", async () => {
            const n = await api.clearSamples();
            await init();
            toast({ title: `Removed ${n} demo idea${n === 1 ? "" : "s"}` });
          })}>
            <Trash2 className="h-3.5 w-3.5" /> {t("Remove demo content")}</Button>
        </div>
      </Card>

      <Card title={t("Maintenance")}>
        <div className="text-[11.5px] leading-relaxed text-muted-foreground">
          {t("IdeaVault writes every idea as Markdown in")}<code className="rounded bg-muted px-1">Ideas/</code> {t("and mirrors it in a SQLite index. If the index is ever lost, rebuild it from those files — no idea is stored only in the database.")}</div>
        <Button variant="outline" size="sm" onClick={() => void api.revealPath(boot?.vault.dbPath ?? "")}>
          <FolderOpen className="h-3.5 w-3.5" /> {t("Show database file")}</Button>
      </Card>

      {restoreTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setRestoreTarget(null)}
          title={t("Restore this backup?")}
          description={t("Your current ideas are first copied aside into backups/pre-restore-… so nothing is ever lost. The vault is then replaced with the backup contents.")}
          confirmLabel={t("Restore backup")}
          destructive
          onConfirm={async () => {
            try {
              await api.backupRestore(restoreTarget);
              setRestoreTarget(null);
              await init();
              toast({ title: "Backup restored", variant: "success" });
            } catch (e) {
              toast({ title: "Restore failed", description: errorMessage(e), variant: "error" });
            }
          }}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- github */

function GithubTab() {
  const { settings, updateSettings, toast } = useApp();
  const [account, setAccount] = React.useState<GithubAccount | null>(null);
  const [repos, setRepos] = React.useState<GithubRepo[]>([]);
  const [token, setToken] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<GitStatus | null>(null);
  const [history, setHistory] = React.useState<CommitEntry[]>([]);
  const [newRepo, setNewRepo] = React.useState({ open: false, name: "ideavault-vault", private: true });
  const [commitMsg, setCommitMsg] = React.useState("");

  const refresh = React.useCallback(async () => {
    try {
      const [acc, st] = await Promise.all([api.githubAccount().catch(() => null), api.gitStatus()]);
      setAccount(acc);
      setStatus(st);
      if (st.initialized) setHistory(await api.gitHistory());
      if (acc) setRepos(await api.githubRepos().catch(() => []));
    } catch {
      /* offline */
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      await refresh();
    } catch (e) {
      toast({ title: "GitHub action failed", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(null);
    }
  };

  const connected = !!account;
  const repoReady = !!settings.githubOwner && !!settings.githubRepo;

  return (
    <div className="space-y-6">
      <Card
        title={t("GitHub account")}
        description={t("Optional. IdeaVault works fully offline without it.")}
      >
        {connected ? (
          <div className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold">
              {(account?.login ?? "?").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-medium">{account?.name || account?.login}</div>
              <div className="truncate text-[11px] text-muted-foreground">@{account?.login}</div>
            </div>
            <Badge variant="success">{t("Connected")}</Badge>
            <Button
              variant="ghost"
              size="xs"
              onClick={() =>
                void act("disconnect", async () => {
                  await api.githubDisconnect(true);
                  setAccount(null);
                  toast({ title: "GitHub disconnected", description: "The token was removed from Windows Credential Manager." });
                })
              }
            >
              {t("Disconnect")}</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-surface-muted/40 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
                <Shield className="h-3.5 w-3.5" /> {t("How to connect")}</div>
              <ol className="ml-4 list-decimal space-y-0.5">
                <li>
                  {t("Open GitHub → Settings → Developer settings → Personal access tokens →")}{" "}
                  <button className="font-medium text-primary hover:underline" onClick={() => void api.githubTokenHelp()}>
                    {t("create a token")}</button>
                </li>
                <li>{t("Choose")}<span className="font-medium text-foreground">{t("fine-grained")}</span> {t("or classic token with the")}<span className="font-medium text-foreground">{t("repo")}</span> {t("scope (that is all IdeaVault needs).")}</li>
                <li>{t("Paste it below. It is stored in the Windows Credential Manager — never in a file, a Markdown note or a git commit.")}</li>
              </ol>
            </div>
            <div className="flex gap-2">
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={t("ghp_… or github_pat_…")}
                className="font-mono text-[11.5px]"
              />
              <Button
                loading={busy === "signin"}
                disabled={!token.trim()}
                onClick={() =>
                  void act("signin", async () => {
                    const acc = await api.githubSignIn(token.trim());
                    setAccount(acc);
                    setToken("");
                    toast({ title: `Signed in as ${acc.login}`, variant: "success" });
                  })
                }
              >
                {t("Connect")}</Button>
            </div>
          </div>
        )}
      </Card>

      {connected ? (
        <Card title={t("Repository")} description={t("Pick an existing repository or create a new private one.")}>
          <div className="flex flex-wrap gap-2">
            <select
              value={repoReady ? `${settings.githubOwner}/${settings.githubRepo}` : ""}
              onChange={(e) => {
                const full = e.target.value;
                if (!full) return;
                void act("connect", async () => {
                  await api.githubConnectRepo(full, settings.githubBranch, "push");
                  await updateSettings({ githubConnected: true });
                  toast({ title: "Repository connected", description: full, variant: "success" });
                });
              }}
              className="h-8.5 min-w-[240px] flex-1 rounded-lg border border-input bg-surface px-2 text-[12px]"
            >
              <option value="">Choose a repository…</option>
              {repos.map((r) => (
                <option key={r.fullName} value={r.fullName}>
                  {r.fullName} {r.private ? "(private)" : "(public)"}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={() => setNewRepo({ ...newRepo, open: true })}>
              <Cloud className="h-3.5 w-3.5" /> {t("Create private repo")}</Button>
          </div>

          {repoReady ? (
            <div className="mt-2 rounded-xl border border-border px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <Github className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[12.5px] font-medium">
                  {settings.githubOwner}/{settings.githubRepo}
                </span>
                <Badge variant="outline">{status?.branch || settings.githubBranch}</Badge>
                {status?.clean ? <Badge variant="success">{t("In sync")}</Badge> : <Badge variant="amber">{t("Local changes")}</Badge>}
                <Button variant="ghost" size="xs" className="ml-auto" onClick={() => void api.githubOpenRepo()}>
                  {t("Open on GitHub")}<ExternalLink className="h-3 w-3" />
                </Button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px]">
                <div className="text-muted-foreground">
                  {t("Ahead")}<span className="font-semibold text-foreground">{status?.ahead ?? 0}</span>
                </div>
                <div className="text-muted-foreground">
                  {t("Behind")}<span className="font-semibold text-foreground">{status?.behind ?? 0}</span>
                </div>
                <div className="text-muted-foreground">
                  {t("Changed")}<span className="font-semibold text-foreground">{(status?.modified.length ?? 0) + (status?.untracked.length ?? 0)}</span>
                </div>
              </div>
            </div>
          ) : null}

          <Field label={t("Branch")}>
            <Input
              value={settings.githubBranch}
              onChange={(e) => void updateSettings({ githubBranch: e.target.value })}
              placeholder={t("main")}
              className="h-8"
            />
          </Field>

          {!settings.githubBranch ? null : null}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              loading={busy === "sync"}
              onClick={() =>
                void act("sync", async () => {
                  const res = await api.gitSync(commitMsg || undefined);
                  setCommitMsg("");
                  toast({ title: "Sync complete", description: res.message, variant: "success" });
                })
              }
            >
              <RefreshCw className="h-3.5 w-3.5" /> {t("Sync now")}</Button>
            <Button
              variant="outline"
              size="sm"
              loading={busy === "push"}
              onClick={() =>
                void act("push", async () => {
                  await api.gitCommit(commitMsg || "");
                  const res = await api.gitPush();
                  setCommitMsg("");
                  toast({ title: "Pushed", description: res.message, variant: "success" });
                })
              }
            >
              {t("Push only")}</Button>
            <Button
              variant="outline"
              size="sm"
              loading={busy === "pull"}
              onClick={() =>
                void act("pull", async () => {
                  const res = await api.gitPull();
                  toast({ title: "Pulled", description: res.message, variant: "success" });
                })
              }
            >
              {t("Pull only")}</Button>
          </div>

          <Field label={t("Commit message (optional)")}>
            <Input
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder={t("IdeaVault sync · today")}
              className="h-8"
            />
          </Field>

          {status && (status.modified.length > 0 || status.untracked.length > 0) ? (
            <div className="rounded-xl border border-border bg-surface-muted/40 p-2.5">
              <div className="mb-1 text-[11px] font-semibold text-foreground">{t("Changes to be committed")}</div>
              <div className="max-h-32 overflow-y-auto font-mono text-[10.5px] text-muted-foreground">
                {[...status.modified, ...status.untracked].slice(0, 40).map((f) => (
                  <div key={f} className="truncate">
                    {f}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {status?.hasConflicts ? (
            <div className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-[11.5px] text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {t("Merge conflicts were detected. IdeaVault never overwrites your files — resolve the conflict in Git, then sync again.")}</div>
            </div>
          ) : null}

          {history.length ? (
            <div>
              <SectionHeader title={t("Recent commits")} />
              <div className="space-y-1">
                {history.slice(0, 5).map((c) => (
                  <div key={c.hash} className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono text-[10px] text-muted-foreground">{c.hash}</span>
                    <span className="min-w-0 flex-1 truncate">{c.message}</span>
                    <span className="shrink-0 text-muted-foreground">{relativeTime(c.date)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card title={t("Git availability")}>
        <div className="flex items-center gap-2 text-[12px]">
          {status?.available ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" /> {t("Git is installed and can commit your vault.")}</>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-amber" />
              {t("Git was not found on this computer. Everything else works; install Git to enable GitHub backup.")}</>
          )}
        </div>
      </Card>

      <Dialog open={newRepo.open} onOpenChange={(v) => setNewRepo({ ...newRepo, open: v })}>
        <DialogContent size="sm">
          <DialogHeader title={t("Create a GitHub repository")} description={t("Private by default. Only the vault is uploaded — never your token.")} />
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("Repository name")}</Label>
              <Input value={newRepo.name} onChange={(e) => setNewRepo({ ...newRepo, name: e.target.value })} />
            </div>
            <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[12px]">
              {t("Private repository")}<input
                type="checkbox"
                checked={newRepo.private}
                onChange={(e) => setNewRepo({ ...newRepo, private: e.target.checked })}
                className="accent-primary"
              />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewRepo({ ...newRepo, open: false })}>
              {t("Cancel")}</Button>
            <Button
              loading={busy === "create"}
              onClick={() =>
                void act("create", async () => {
                  const repo = await api.githubCreateRepo(newRepo.name.trim(), newRepo.private, "My IdeaVault ideas");
                  await api.githubConnectRepo(repo.fullName, repo.defaultBranch, "push");
                  await updateSettings({ githubConnected: true });
                  setNewRepo({ ...newRepo, open: false });
                  toast({ title: "Repository created", description: repo.fullName, variant: "success" });
                })
              }
            >
              {t("Create & connect")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------- about */

/* ------------------------------------------------------------------ helpers */

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-3">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em]">{title}</h2>
        {description ? <p className="mt-0.5 text-[11.5px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Label className="text-[12px] text-foreground/85">{label}</Label>
      <div className="w-full sm:w-[260px]">{children}</div>
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12px] text-foreground"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {t(o.label)}
        </option>
      ))}
    </select>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-[12.5px] font-medium text-foreground">{label}</div>
        {description ? <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{description}</div> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-muted/40 px-2.5 py-1.5">
      <div className="text-[13px] font-semibold tabular-nums text-foreground">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}

export { Skeleton, Loader2, ChevronRight, User, GitBranch, History, Trash2, Upload, Download };
