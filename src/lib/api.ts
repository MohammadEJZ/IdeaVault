import { invoke } from "@tauri-apps/api/core";
import type {
  Attachment,
  BackupEntry,
  Bootstrap,
  CommitEntry,
  Counts,
  DashboardData,
  Folder,
  GitStatus,
  GithubAccount,
  GithubRepo,
  Idea,
  IdeaInput,
  IdeaList,
  IdeaQuery,
  Settings,
  SyncResult,
  Task,
  TaskBoard,
  TaskCounts,
  TaskInput,
  TaskQuery,
  Tag,
  VaultInfo,
} from "./types";

export const api = {
  bootstrap: () => invoke<Bootstrap>("bootstrap"),
  counts: () => invoke<Counts>("counts"),
  dashboard: () => invoke<DashboardData>("dashboard"),

  folders: () => invoke<Folder[]>("list_folders"),
  tags: () => invoke<Tag[]>("list_tags"),

  listIdeas: (query: IdeaQuery) => invoke<IdeaList>("list_ideas", { query }),
  getIdea: (id: string) => invoke<Idea>("get_idea", { id }),
  createIdea: (input: IdeaInput) => invoke<Idea>("create_idea", { input }),
  updateIdea: (id: string, input: IdeaInput) => invoke<Idea>("update_idea", { id, input }),
  deleteIdea: (id: string) => invoke<void>("delete_idea", { id }),
  restoreIdea: (id: string) => invoke<Idea>("restore_idea", { id }),
  purgeIdea: (id: string) => invoke<void>("purge_idea", { id }),
  duplicateIdea: (id: string) => invoke<Idea>("duplicate_idea", { id }),
  moveIdeas: (ids: string[], folderId: string | null) =>
    invoke<void>("move_ideas", { ids, folderId }),

  createFolder: (name: string, parentId?: string | null, color?: string | null) =>
    invoke<Folder>("create_folder", { name, parentId: parentId ?? null, color: color ?? null }),
  updateFolder: (args: {
    id: string;
    name?: string | null;
    parentId?: string | null;
    clearParent?: boolean;
    color?: string | null;
  }) =>
    invoke<void>("update_folder", {
      id: args.id,
      name: args.name ?? null,
      parentId: args.parentId ?? null,
      clearParent: args.clearParent ?? false,
      color: args.color ?? null,
    }),
  deleteFolder: (id: string, moveTo: string | null) =>
    invoke<void>("delete_folder", { id, moveTo }),

  renameTag: (id: string, name: string) => invoke<void>("rename_tag", { id, name }),
  deleteTag: (id: string) => invoke<void>("delete_tag", { id }),
  setTagColor: (id: string, color: string | null) => invoke<void>("set_tag_color", { id, color }),

  search: (query: string, limit = 60) => invoke<IdeaList>("search", { query, limit }),

  settingsGet: () => invoke<Settings>("settings_get"),
  settingsSet: (patch: Record<string, unknown>) => invoke<Settings>("settings_set", { patch }),

  vaultPickDirectory: () => invoke<string | null>("vault_pick_directory"),
  vaultSwitch: (path: string) => invoke<Bootstrap>("vault_switch", { path }),
  vaultInfo: () => invoke<VaultInfo>("vault_info"),
  vaultExportZip: () => invoke<string | null>("vault_export_zip"),

  openPath: (path: string) => invoke<void>("open_path", { path }),
  revealPath: (path: string) => invoke<void>("reveal_path", { path }),
  openUrl: (url: string) => invoke<void>("open_url", { url }),
  copyText: (text: string) => invoke<void>("copy_text", { text }),
  showMainWindow: () => invoke<void>("show_main_window"),

  attachmentPickAdd: (ideaId: string) => invoke<Attachment[]>("attachment_pick_and_add", { ideaId }),
  attachmentAddPaths: (ideaId: string, paths: string[]) =>
    invoke<Attachment[]>("attachment_add_paths", { ideaId, paths }),
  attachmentRemove: (id: string) => invoke<void>("attachment_remove", { id }),
  attachmentRename: (id: string, name: string) =>
    invoke<Attachment>("attachment_rename", { id, name }),

  importMarkdown: () => invoke<number>("import_markdown"),
  exportMarkdown: () => invoke<string | null>("export_markdown"),
  rebuildIndex: () => invoke<number>("rebuild_index"),

  backupCreate: (label?: string) => invoke<BackupEntry>("backup_create", { label: label ?? null }),
  backupList: () => invoke<BackupEntry[]>("backup_list"),
  backupRestore: (path: string) => invoke<void>("backup_restore", { path }),
  backupChooseFile: () => invoke<string | null>("backup_choose_file"),

  gitStatus: () => invoke<GitStatus>("git_status"),
  gitInit: () => invoke<GitStatus>("git_init"),
  gitCommit: (message: string) => invoke<GitStatus>("git_commit", { message }),
  gitPush: (branch?: string) => invoke<SyncResult>("git_push", { branch: branch ?? null }),
  gitPull: (branch?: string) => invoke<SyncResult>("git_pull", { branch: branch ?? null }),
  gitSync: (message?: string, branch?: string) =>
    invoke<SyncResult>("git_sync", { message: message ?? null, branch: branch ?? null }),
  gitHistory: () => invoke<CommitEntry[]>("git_history"),
  gitSetRemote: (url: string) => invoke<GitStatus>("git_set_remote", { url }),

  githubSignIn: (token: string) => invoke<GithubAccount>("github_sign_in", { token }),
  githubAccount: () => invoke<GithubAccount | null>("github_account_cached"),
  githubRepos: () => invoke<GithubRepo[]>("github_repos"),
  githubCreateRepo: (name: string, isPrivate: boolean, description?: string) =>
    invoke<GithubRepo>("github_create_repo", {
      name,
      private: isPrivate,
      description: description ?? null,
    }),
  githubConnectRepo: (fullName: string, branch?: string, mode?: "push" | "clone") =>
    invoke<GitStatus>("github_connect_repo", {
      fullName,
      branch: branch ?? null,
      mode: mode ?? "push",
    }),
  githubDisconnect: (forgetToken: boolean) =>
    invoke<void>("github_disconnect", { forgetToken }),
  githubTokenHelp: () => invoke<void>("github_pick_token_help"),
  githubOpenRepo: () => invoke<void>("github_open_repo"),

  seedSamples: () => invoke<number>("seed_samples"),
  clearSamples: () => invoke<number>("clear_samples"),

  taskBoard: (query: TaskQuery) => invoke<TaskBoard>("task_board", { query }),
  taskCounts: () => invoke<TaskCounts>("task_counts"),
  taskGet: (id: string) => invoke<Task>("task_get", { id }),
  taskCreate: (input: TaskInput) => invoke<Task>("task_create", { input }),
  taskUpdate: (id: string, input: TaskInput) => invoke<Task>("task_update", { id, input }),
  taskDelete: (id: string) => invoke<void>("task_delete", { id }),
  taskMove: (id: string, status: string, sortOrder?: number) =>
    invoke<Task>("task_move", { id, status, sortOrder: sortOrder ?? null }),
  taskSeedDemo: () => invoke<number>("task_seed_demo"),
  taskArchive: (id: string, archived: boolean) => invoke<Task>("task_archive", { id, archived }),

  reportExport: (request: {
    format: "pdf" | "excel";
    language: string;
    title: string;
    scope?: string;
    folderId?: string | null;
    tagId?: string | null;
    search?: string | null;
    status?: string | null;
    dateFrom?: string | null;
    dateTo?: string | null;
    includeContent?: boolean;
  }) => invoke<string | null>("report_export", { request }),

  hideCapture: () => invoke<void>("hide_capture_window"),
  openCapture: () => invoke<void>("open_capture_window"),
};

export function errorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) return String((e as Error).message);
  return "Something went wrong";
}
