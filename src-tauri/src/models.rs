use serde::{Deserialize, Serialize};

pub const STATUSES: [&str; 7] = [
    "inbox",
    "exploring",
    "planned",
    "in_progress",
    "on_hold",
    "completed",
    "archived",
];

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct IdeaSummary {
    pub id: String,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub folder_id: Option<String>,
    pub folder_path: String,
    pub tags: Vec<Tag>,
    pub status: String,
    pub favorite: bool,
    pub priority: Option<String>,
    pub kind: Option<String>,
    pub cover_image: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub archived: bool,
    pub deleted_at: Option<String>,
    pub attachment_count: i64,
    pub is_sample: bool,
    pub excerpt: Option<String>,
    pub rank: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Idea {
    pub id: String,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub content: String,
    pub folder_id: Option<String>,
    pub folder_path: String,
    pub tags: Vec<Tag>,
    pub status: String,
    pub favorite: bool,
    pub priority: Option<String>,
    pub kind: Option<String>,
    pub cover_image: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub archived: bool,
    pub is_sample: bool,
    pub attachments: Vec<Attachment>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub color: Option<String>,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub color: Option<String>,
    pub icon: Option<String>,
    pub sort_order: i64,
    pub path: String,
    pub idea_count: i64,
    pub total_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    pub idea_id: String,
    pub filename: String,
    pub rel_path: String,
    pub abs_path: String,
    pub mime: String,
    pub kind: String,
    pub size: i64,
    pub sha256: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct IdeaInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub content: Option<String>,
    pub folder_id: Option<String>,
    #[serde(default)]
    pub clear_folder: bool,
    pub status: Option<String>,
    pub favorite: Option<bool>,
    pub priority: Option<String>,
    pub kind: Option<String>,
    pub tags: Option<Vec<String>>,
    pub cover_image: Option<String>,
    pub archived: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct IdeaQuery {
    /// all | inbox | favorites | archived | recent | folder | tag | search | trashed
    #[serde(default)]
    pub scope: Option<String>,
    pub folder_id: Option<String>,
    /// include ideas from nested folders
    #[serde(default)]
    pub include_descendants: bool,
    pub tag_id: Option<String>,
    pub status: Option<String>,
    pub search: Option<String>,
    /// updated | created | title | favorite | status
    #[serde(default)]
    pub sort: Option<String>,
    #[serde(default)]
    pub desc: bool,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
    #[serde(default)]
    pub has_attachments: bool,
    #[serde(default)]
    pub has_images: bool,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct IdeaList {
    pub items: Vec<IdeaSummary>,
    pub total: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    #[serde(default)]
    pub all: i64,
    pub inbox: i64,
    pub favorites: i64,
    pub archived: i64,
    pub trashed: i64,
    pub in_progress: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub theme: String,
    #[serde(default = "default_language")]
    pub language: String,
    pub accent: String,
    pub default_view: String,
    pub startup_page: String,
    pub default_status: String,
    pub editor_font_size: i64,
    pub editor_font_family: String,
    pub editor_mode: String,
    pub autosave: bool,
    pub card_density: String,
    pub sidebar_collapsed: bool,
    pub vault_path: String,
    pub last_backup_at: String,
    pub auto_backup: bool,
    pub github_repo: String,
    pub github_owner: String,
    pub github_branch: String,
    pub github_connected: bool,
    pub github_last_sync: String,
    pub demo_installed: bool,
    pub confirm_delete: bool,
    pub show_relative_dates: bool,
    // Developer profile shown in Settings → About
    pub dev_name: String,
    pub dev_role: String,
    pub dev_github: String,
    pub dev_email: String,
    pub dev_site: String,
}

pub fn default_language() -> String {
    "en".to_string()
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "system".into(),
            language: "en".into(),
            accent: "indigo".into(),
            default_view: "grid".into(),
            startup_page: "dashboard".into(),
            default_status: "inbox".into(),
            editor_font_size: 15,
            editor_font_family: "default".into(),
            editor_mode: "rich".into(),
            autosave: true,
            card_density: "comfortable".into(),
            sidebar_collapsed: false,
            vault_path: String::new(),
            last_backup_at: String::new(),
            auto_backup: false,
            github_repo: String::new(),
            github_owner: String::new(),
            github_branch: "main".into(),
            github_connected: false,
            github_last_sync: String::new(),
            demo_installed: false,
            confirm_delete: true,
            show_relative_dates: true,
            dev_name: "Mohammad Javad Emamjomeh".into(),
            dev_role: "Designer & developer".into(),
            dev_github: "https://github.com/MohammadEJZ/".into(),
            dev_email: "mj.emamjomeh1@gmail.com".into(),
            dev_site: "https://linkedin.com/in/mohammad-javad-emamjomeh-9a8848320".into(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VaultInfo {
    pub path: String,
    pub db_path: String,
    pub db_size: i64,
    pub ideas_size: i64,
    pub attachments_size: i64,
    pub total_size: i64,
    pub idea_count: i64,
    pub attachment_count: i64,
    pub schema_version: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub app_version: String,
    pub vault: VaultInfo,
    pub settings: Settings,
    pub folders: Vec<Folder>,
    pub tags: Vec<Tag>,
    pub counts: Counts,
    pub github_authenticated: bool,
    pub git_available: bool,
    pub platform: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Dashboard {
    pub recent: Vec<IdeaSummary>,
    pub favorites: Vec<IdeaSummary>,
    pub inbox: Vec<IdeaSummary>,
    pub in_progress: Vec<IdeaSummary>,
    pub folders: Vec<Folder>,
    pub counts: Counts,
    pub total_ideas: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub available: bool,
    pub initialized: bool,
    pub branch: String,
    pub remote: String,
    pub ahead: i64,
    pub behind: i64,
    pub modified: Vec<String>,
    pub untracked: Vec<String>,
    pub staged: Vec<String>,
    pub has_conflicts: bool,
    pub last_commit: String,
    pub last_commit_at: String,
    pub clean: bool,
    pub error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    pub ok: bool,
    pub message: String,
    pub status: GitStatus,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CommitEntry {
    pub hash: String,
    pub message: String,
    pub author: String,
    pub date: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
    pub name: String,
    pub path: String,
    pub size: i64,
    pub created_at: String,
}

// ---------------------------------------------------------------- tasks

pub const TASK_STATUSES: [&str; 5] = ["backlog", "todo", "doing", "blocked", "done"];

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub status: String,
    pub priority: String,
    pub idea_id: Option<String>,
    pub idea_title: Option<String>,
    pub folder_id: Option<String>,
    pub folder_path: String,
    pub due_at: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
    pub archived: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub idea_id: Option<String>,
    #[serde(default)]
    pub clear_idea: bool,
    pub folder_id: Option<String>,
    #[serde(default)]
    pub clear_folder: bool,
    pub due_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskQuery {
    pub idea_id: Option<String>,
    pub folder_id: Option<String>,
    pub status: Option<String>,
    pub search: Option<String>,
    pub include_done: Option<bool>,
    /// include archived tasks (default: no)
    #[serde(default)]
    pub include_archived: bool,
    /// only archived tasks
    #[serde(default)]
    pub archived_only: bool,
    /// ISO date bounds applied to due date (falling back to created date)
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskCounts {
    pub backlog: i64,
    pub todo: i64,
    pub doing: i64,
    pub blocked: i64,
    pub done: i64,
    pub open: i64,
    pub overdue: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskBoard {
    pub tasks: Vec<Task>,
    pub counts: TaskCounts,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GithubAccount {
    pub login: String,
    pub name: String,
    pub avatar_url: String,
    pub html_url: String,
    pub scopes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GithubRepo {
    pub name: String,
    pub full_name: String,
    pub private: bool,
    pub html_url: String,
    pub clone_url: String,
    pub default_branch: String,
}
