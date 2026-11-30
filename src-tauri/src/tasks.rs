use crate::db::{new_id, now_iso};
use crate::error::{err, AppResult};
use crate::models::*;
use crate::vault::Vault;
use rusqlite::{params, Connection, OptionalExtension, Row};
use std::path::Path;

/// The task workflow. Each status lists the statuses it may move to, so the board and the
/// backend agree on what a legal transition is.
pub fn allowed_transitions(from: &str) -> &'static [&'static str] {
    match from {
        "backlog" => &["todo"],
        "todo" => &["doing", "backlog"],
        "doing" => &["blocked", "done", "todo"],
        "blocked" => &["doing"],
        "done" => &["todo"],
        _ => &[],
    }
}

fn row_to_task(r: &Row<'_>) -> rusqlite::Result<Task> {
    Ok(Task {
        id: r.get("id")?,
        title: r.get("title")?,
        description: r.get("description")?,
        status: r.get("status")?,
        priority: r.get("priority")?,
        idea_id: r.get("idea_id")?,
        idea_title: None,
        folder_id: r.get("folder_id")?,
        folder_path: String::new(),
        due_at: r.get("due_at")?,
        sort_order: r.get("sort_order")?,
        created_at: r.get("created_at")?,
        updated_at: r.get("updated_at")?,
        completed_at: r.get("completed_at")?,
        archived: r.get::<_, i64>("archived").unwrap_or(0) != 0,
    })
}

const TASK_COLS: &str = "id, title, description, status, priority, idea_id, folder_id, due_at, sort_order, created_at, updated_at, completed_at, archived";

fn hydrate(conn: &Connection, mut task: Task) -> Task {
    if let Some(idea_id) = &task.idea_id {
        task.idea_title = conn
            .query_row("SELECT title FROM ideas WHERE id = ?1", [idea_id], |r| {
                r.get::<_, String>(0)
            })
            .optional()
            .ok()
            .flatten();
    }
    task.folder_path = crate::repo::folder_path_string(conn, task.folder_id.as_deref());
    task
}

pub fn list_tasks(conn: &Connection, q: &TaskQuery) -> AppResult<Vec<Task>> {
    let mut where_parts: Vec<String> = Vec::new();
    if let Some(id) = &q.idea_id {
        where_parts.push(format!("t.idea_id = '{}'", id.replace('\'', "")));
    }
    if let Some(fid) = &q.folder_id {
        let ids = crate::repo::folder_descendants(conn, fid);
        let list = ids
            .iter()
            .map(|i| format!("'{}'", i.replace('\'', "")))
            .collect::<Vec<_>>()
            .join(",");
        where_parts.push(format!(
            "(t.folder_id IN ({list}) OR EXISTS (SELECT 1 FROM ideas i WHERE i.id = t.idea_id AND i.folder_id IN ({list})))"
        ));
    }
    if let Some(status) = &q.status {
        if TASK_STATUSES.contains(&status.as_str()) {
            where_parts.push(format!("t.status = '{}'", status.replace('\'', "")));
        }
    }
    if q.include_done == Some(false) {
        where_parts.push("t.status != 'done'".into());
    }
    if q.archived_only {
        where_parts.push("t.archived = 1".into());
    } else if !q.include_archived {
        where_parts.push("t.archived = 0".into());
    }
    if let Some(from) = q.date_from.as_ref().filter(|s| !s.trim().is_empty()) {
        let from = only_date_chars(from);
        if !from.is_empty() {
            where_parts.push(format!(
                "COALESCE(date(t.due_at), date(t.created_at)) >= date('{from}')"
            ));
        }
    }
    if let Some(to) = q.date_to.as_ref().filter(|s| !s.trim().is_empty()) {
        let to = only_date_chars(to);
        if !to.is_empty() {
            where_parts.push(format!(
                "COALESCE(date(t.due_at), date(t.created_at)) <= date('{to}')"
            ));
        }
    }
    if let Some(search) = q.search.as_ref().filter(|s| !s.trim().is_empty()) {
        let needle = search.trim().replace('\'', "''");
        where_parts.push(format!(
            "(t.title LIKE '%{needle}%' OR t.description LIKE '%{needle}%')"
        ));
    }
    let where_sql = if where_parts.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_parts.join(" AND "))
    };
    let sql = format!(
        "SELECT {TASK_COLS} FROM tasks t {where_sql} ORDER BY t.sort_order ASC, t.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_task)?;
    Ok(rows
        .filter_map(|r| r.ok())
        .map(|t| hydrate(conn, t))
        .collect())
}

pub fn get_task(conn: &Connection, id: &str) -> AppResult<Task> {
    let task = conn
        .query_row(
            &format!("SELECT {TASK_COLS} FROM tasks WHERE id = ?1"),
            [id],
            row_to_task,
        )
        .optional()?
        .ok_or_else(|| crate::error::AppError::Msg("Task not found".into()))?;
    Ok(hydrate(conn, task))
}

pub fn counts(conn: &Connection) -> TaskCounts {
    let mut c = TaskCounts::default();
    let mut stmt = match conn.prepare("SELECT status, COUNT(*) FROM tasks GROUP BY status") {
        Ok(s) => s,
        Err(_) => return c,
    };
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)));
    if let Ok(rows) = rows {
        for (status, n) in rows.flatten() {
            match status.as_str() {
                "backlog" => c.backlog = n,
                "todo" => c.todo = n,
                "doing" => c.doing = n,
                "blocked" => c.blocked = n,
                "done" => c.done = n,
                _ => {}
            }
        }
    }
    c.open = c.backlog + c.todo + c.doing + c.blocked;
    c.overdue = conn
        .query_row(
            "SELECT COUNT(*) FROM tasks WHERE status != 'done' AND due_at IS NOT NULL AND due_at < ?1",
            [now_iso()],
            |r| r.get::<_, i64>(0),
        )
        .unwrap_or(0);
    c
}

pub fn board(conn: &Connection, q: &TaskQuery) -> AppResult<TaskBoard> {
    Ok(TaskBoard {
        tasks: list_tasks(conn, q)?,
        counts: counts(conn),
    })
}

fn next_order(conn: &Connection, status: &str) -> i64 {
    conn.query_row(
        "SELECT COALESCE(MAX(sort_order), 0) + 10 FROM tasks WHERE status = ?1",
        [status],
        |r| r.get::<_, i64>(0),
    )
    .unwrap_or(10)
}

fn valid_status(value: Option<String>, fallback: &str) -> String {
    value
        .filter(|s| TASK_STATUSES.contains(&s.as_str()))
        .unwrap_or_else(|| fallback.to_string())
}

fn validate_priority(value: Option<String>, fallback: &str) -> String {
    value
        .filter(|p| matches!(p.as_str(), "very_low" | "low" | "medium" | "high" | "very_high"))
        .unwrap_or_else(|| fallback.to_string())
}

fn ensure_idea(conn: &Connection, idea_id: &Option<String>) -> AppResult<()> {
    if let Some(id) = idea_id {
        let exists = conn
            .query_row("SELECT 1 FROM ideas WHERE id = ?1", [id], |_| Ok(true))
            .optional()?
            .unwrap_or(false);
        if !exists {
            return err("Linked idea not found");
        }
    }
    Ok(())
}

fn ensure_folder(conn: &Connection, folder_id: &Option<String>) -> AppResult<()> {
    if let Some(id) = folder_id {
        let exists = conn
            .query_row("SELECT 1 FROM folders WHERE id = ?1", [id], |_| Ok(true))
            .optional()?
            .unwrap_or(false);
        if !exists {
            return err("Linked folder not found");
        }
    }
    Ok(())
}

pub fn create_task(conn: &Connection, vault: &Vault, input: &TaskInput) -> AppResult<Task> {
    let title = input
        .title
        .clone()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .ok_or_else(|| crate::error::AppError::Msg("A task needs a title".into()))?;
    let status = valid_status(input.status.clone(), "backlog");
    let priority = validate_priority(input.priority.clone(), "medium");
    ensure_idea(conn, &input.idea_id)?;
    ensure_folder(conn, &input.folder_id)?;

    let id = new_id("task");
    let ts = now_iso();
    let order = next_order(conn, &status);
    conn.execute(
        &format!(
            "INSERT INTO tasks({TASK_COLS}) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?10,?11,0)"
        ),
        params![
            id,
            title,
            input.description.clone().unwrap_or_default(),
            status,
            priority,
            input.idea_id,
            input.folder_id,
            input.due_at,
            order,
            ts,
            if status == "done" { Some(ts.clone()) } else { None }
        ],
    )?;
    let task = get_task(conn, &id)?;
    mirror(conn, vault)?;
    Ok(task)
}

pub fn update_task(conn: &Connection, vault: &Vault, id: &str, input: &TaskInput) -> AppResult<Task> {
    let existing = get_task(conn, id)?;
    ensure_idea(conn, &input.idea_id)?;
    ensure_folder(conn, &input.folder_id)?;

    let title = input
        .title
        .clone()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .unwrap_or(existing.title.clone());
    let description = input
        .description
        .clone()
        .unwrap_or(existing.description.clone());
    let priority = validate_priority(input.priority.clone(), &existing.priority);
    let idea_id = if input.clear_idea {
        None
    } else {
        input.idea_id.clone().or(existing.idea_id.clone())
    };
    let folder_id = if input.clear_folder {
        None
    } else {
        input.folder_id.clone().or(existing.folder_id.clone())
    };
    let due_at = if input.due_at.is_some() {
        input.due_at.clone()
    } else {
        existing.due_at.clone()
    };
    let status = valid_status(input.status.clone(), &existing.status);
    let completed_at = if status == "done" {
        existing.completed_at.clone().or_else(|| Some(now_iso()))
    } else {
        None
    };

    conn.execute(
        "UPDATE tasks SET title=?2, description=?3, priority=?4, idea_id=?5, folder_id=?6,
            due_at=?7, completed_at=?8, updated_at=?9 WHERE id=?1",
        params![
            id,
            title,
            description,
            priority,
            idea_id,
            folder_id,
            due_at,
            completed_at,
            now_iso()
        ],
    )?;
    if status != existing.status {
        move_task(conn, vault, id, &status, 0)?;
    } else {
        mirror(conn, vault)?;
    }
    get_task(conn, id)
}

/// Move a task to another workflow column, enforcing the workflow.
pub fn move_task(conn: &Connection, vault: &Vault, id: &str, to: &str, sort_order: i64) -> AppResult<Task> {
    let existing = get_task(conn, id)?;
    if !TASK_STATUSES.contains(&to) {
        return err("Unknown task status");
    }
    if to != existing.status {
        if !allowed_transitions(&existing.status).contains(&to) {
            return err(format!(
                "This task cannot move from {} to {} yet",
                existing.status, to
            ));
        }
    }
    let order = if sort_order > 0 {
        sort_order
    } else {
        next_order(conn, to)
    };
    let completed_at = if to == "done" {
        existing.completed_at.clone().or_else(|| Some(now_iso()))
    } else {
        None
    };
    conn.execute(
        "UPDATE tasks SET status=?2, sort_order=?3, completed_at=?4, updated_at=?5 WHERE id=?1",
        params![id, to, order, completed_at, now_iso()],
    )?;
    mirror(conn, vault)?;
    get_task(conn, id)
}

/// Archive a task so it disappears from the board but stays searchable.
pub fn archive_task(conn: &Connection, vault: &Vault, id: &str, archived: bool) -> AppResult<Task> {
    conn.execute(
        "UPDATE tasks SET archived = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, archived as i64, now_iso()],
    )?;
    mirror(conn, vault)?;
    get_task(conn, id)
}

pub fn delete_task(conn: &Connection, vault: &Vault, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM tasks WHERE id = ?1", [id])?;
    mirror(conn, vault)?;
    Ok(())
}

/// Keep a human-readable, git-friendly mirror of the task board inside the vault.
pub fn mirror(conn: &Connection, vault: &Vault) -> AppResult<()> {
    let tasks = list_tasks(
        conn,
        &TaskQuery {
            include_done: Some(true),
            include_archived: true,
            ..Default::default()
        },
    )?;
    let json = serde_json::json!({
        "format": "ideavault-tasks",
        "version": 1,
        "updated": now_iso(),
        "workflow": TASK_STATUSES,
        "tasks": tasks,
    });
    let dir = vault.root.join("Tasks");
    std::fs::create_dir_all(&dir)?;
    let path = dir.join("tasks.json");
    let body = serde_json::to_string_pretty(&json)?;
    crate::repo::write_atomic(&path, &body)?;
    Ok(())
}

pub fn rebuild_mirror(conn: &Connection, vault: &Vault) -> AppResult<()> {
    mirror(conn, vault)
}

/// Seed a few tasks that reference the demo ideas, so the board is not empty on first run.
pub fn seed_for_ideas(conn: &Connection, vault: &Vault) -> AppResult<i64> {
    let mut created = 0;
    let ideas: Vec<(String, String)> = {
        let mut stmt = conn.prepare(
            "SELECT id, title FROM ideas WHERE is_sample = 1 AND deleted_at IS NULL LIMIT 3",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    for (index, (idea_id, title)) in ideas.iter().enumerate() {
        let status = ["backlog", "todo", "doing"][index.min(2)];
        let input = TaskInput {
            title: Some(format!("Next step for “{title}”")),
            description: Some("Generated example task — edit or delete it.".into()),
            status: Some(status.into()),
            priority: Some("medium".into()),
            idea_id: Some(idea_id.clone()),
            ..Default::default()
        };
        create_task(conn, vault, &input)?;
        created += 1;
    }
    Ok(created)
}

pub fn tasks_file_path(vault: &Vault) -> std::path::PathBuf {
    vault.root.join("Tasks").join("tasks.json")
}

pub fn _unused(_p: &Path) {}

/// Keep only digits and dashes so a date filter can be embedded in SQL safely.
fn only_date_chars(value: &str) -> String {
    value
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '-')
        .take(10)
        .collect()
}
