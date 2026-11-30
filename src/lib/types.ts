export type Status =
  | "inbox"
  | "exploring"
  | "planned"
  | "in_progress"
  | "on_hold"
  | "completed"
  | "archived";

export const STATUSES: { value: Status; label: string; dot: string }[] = [
  { value: "inbox", label: "Inbox", dot: "bg-slate-400" },
  { value: "exploring", label: "Exploring", dot: "bg-sky-500" },
  { value: "planned", label: "Planned", dot: "bg-indigo-500" },
  { value: "in_progress", label: "In progress", dot: "bg-amber-500" },
  { value: "on_hold", label: "On hold", dot: "bg-rose-400" },
  { value: "completed", label: "Completed", dot: "bg-emerald-500" },
];

export const PRIORITY_LABELS: Record<string, { label: string; tone: string }> = {
  very_low: { label: "Very low", tone: "text-slate-500" },
  low: { label: "Low", tone: "text-sky-600 dark:text-sky-400" },
  medium: { label: "Medium", tone: "text-indigo-600 dark:text-indigo-400" },
  high: { label: "High", tone: "text-amber-600 dark:text-amber-400" },
  very_high: { label: "Very high", tone: "text-rose-600 dark:text-rose-400" },
};

export const PRIORITIES = ["very_low", "low", "medium", "high", "very_high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Tag {
  id: string;
  name: string;
  color: string | null;
  count: number;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color: string | null;
  icon: string | null;
  sortOrder: number;
  path: string;
  ideaCount: number;
  totalCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  ideaId: string;
  filename: string;
  relPath: string;
  absPath: string;
  mime: string;
  kind: "image" | "pdf" | "audio" | "video" | "text" | "document" | "sheet" | "archive" | "file";
  size: number;
  sha256: string;
  createdAt: string;
}

export interface IdeaSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  folderId: string | null;
  folderPath: string;
  tags: Tag[];
  status: Status;
  favorite: boolean;
  priority: Priority | null;
  kind: string | null;
  coverImage: string | null;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  deletedAt: string | null;
  attachmentCount: number;
  isSample: boolean;
  excerpt: string | null;
  rank: number | null;
}

export interface Idea extends Omit<IdeaSummary, "attachmentCount" | "excerpt" | "rank"> {
  content: string;
  attachments: Attachment[];
}

export interface IdeaInput {
  title?: string | null;
  description?: string | null;
  content?: string | null;
  folderId?: string | null;
  clearFolder?: boolean;
  status?: Status | null;
  favorite?: boolean | null;
  priority?: string | null;
  kind?: string | null;
  tags?: string[] | null;
  coverImage?: string | null;
  archived?: boolean | null;
}

export interface IdeaQuery {
  scope?: string;
  folderId?: string | null;
  includeDescendants?: boolean;
  tagId?: string | null;
  status?: string | null;
  search?: string | null;
  sort?: string;
  desc?: boolean;
  limit?: number;
  offset?: number;
  hasAttachments?: boolean;
  hasImages?: boolean;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface IdeaList {
  items: IdeaSummary[];
  total: number;
}

export interface Counts {
  all: number;
  inbox: number;
  favorites: number;
  archived: number;
  trashed: number;
  inProgress: number;
}

export interface Settings {
  theme: "light" | "dark" | "system";
  language: "en" | "fa" | "ar";
  accent: string;
  defaultView: "grid" | "list" | "gallery";
  startupPage: string;
  defaultStatus: Status;
  editorFontSize: number;
  editorFontFamily: string;
  editorMode: "rich" | "source";
  autosave: boolean;
  cardDensity: "comfortable" | "compact";
  sidebarCollapsed: boolean;
  vaultPath: string;
  lastBackupAt: string;
  autoBackup: boolean;
  githubRepo: string;
  githubOwner: string;
  githubBranch: string;
  githubConnected: boolean;
  githubLastSync: string;
  demoInstalled: boolean;
  confirmDelete: boolean;
  showRelativeDates: boolean;
  devName: string;
  devRole: string;
  devGithub: string;
  devEmail: string;
  devSite: string;
}

export interface VaultInfo {
  path: string;
  dbPath: string;
  dbSize: number;
  ideasSize: number;
  attachmentsSize: number;
  totalSize: number;
  ideaCount: number;
  attachmentCount: number;
  schemaVersion: number;
}

export interface Bootstrap {
  appVersion: string;
  vault: VaultInfo;
  settings: Settings;
  folders: Folder[];
  tags: Tag[];
  counts: Counts;
  githubAuthenticated: boolean;
  gitAvailable: boolean;
  platform: string;
}

export interface DashboardData {
  recent: IdeaSummary[];
  favorites: IdeaSummary[];
  inbox: IdeaSummary[];
  inProgress: IdeaSummary[];
  folders: Folder[];
  counts: Counts;
  totalIdeas: number;
}

export type TaskStatus = "backlog" | "todo" | "doing" | "blocked" | "done";

export const TASK_STATUSES: { value: TaskStatus; label: string; tone: string }[] = [
  { value: "backlog", label: "Backlog", tone: "slate" },
  { value: "todo", label: "To do", tone: "indigo" },
  { value: "doing", label: "In progress", tone: "amber" },
  { value: "blocked", label: "Blocked", tone: "rose" },
  { value: "done", label: "Done", tone: "emerald" },
];

/** Legal workflow moves; the backend enforces the same map. */
export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  backlog: ["todo"],
  todo: ["doing", "backlog"],
  doing: ["blocked", "done", "todo"],
  blocked: ["doing"],
  done: ["todo"],
};

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: "very_low" | "low" | "medium" | "high" | "very_high";
  ideaId: string | null;
  ideaTitle: string | null;
  folderId: string | null;
  folderPath: string;
  dueAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  archived: boolean;
}

export interface TaskInput {
  title?: string | null;
  description?: string | null;
  status?: TaskStatus | null;
  priority?: string | null;
  ideaId?: string | null;
  clearIdea?: boolean;
  folderId?: string | null;
  clearFolder?: boolean;
  dueAt?: string | null;
}

export interface TaskQuery {
  ideaId?: string | null;
  folderId?: string | null;
  status?: string | null;
  search?: string | null;
  includeDone?: boolean;
  includeArchived?: boolean;
  archivedOnly?: boolean;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface TaskCounts {
  backlog: number;
  todo: number;
  doing: number;
  blocked: number;
  done: number;
  open: number;
  overdue: number;
}

export interface TaskBoard {
  tasks: Task[];
  counts: TaskCounts;
}

export interface GitStatus {
  available: boolean;
  initialized: boolean;
  branch: string;
  remote: string;
  ahead: number;
  behind: number;
  modified: string[];
  untracked: string[];
  staged: string[];
  hasConflicts: boolean;
  lastCommit: string;
  lastCommitAt: string;
  clean: boolean;
  error: string | null;
}

export interface SyncResult {
  ok: boolean;
  message: string;
  status: GitStatus;
}

export interface CommitEntry {
  hash: string;
  message: string;
  author: string;
  date: string;
}

export interface BackupEntry {
  name: string;
  path: string;
  size: number;
  createdAt: string;
}

export interface GithubAccount {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  scopes: string;
}

export interface GithubRepo {
  name: string;
  fullName: string;
  private: boolean;
  htmlUrl: string;
  cloneUrl: string;
  defaultBranch: string;
}
