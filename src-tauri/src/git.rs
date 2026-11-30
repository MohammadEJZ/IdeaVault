use crate::error::{err, AppResult};
use crate::models::{CommitEntry, GitStatus};
use std::path::Path;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub fn git_bin() -> String {
    std::env::var("IDEAVAULT_GIT").unwrap_or_else(|_| "git".to_string())
}

pub fn available() -> bool {
    Command::new(git_bin())
        .arg("--version")
        .creation_flags_safe()
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

trait NoWindow {
    fn creation_flags_safe(&mut self) -> &mut Self;
}

impl NoWindow for Command {
    fn creation_flags_safe(&mut self) -> &mut Self {
        #[cfg(windows)]
        {
            self.creation_flags(CREATE_NO_WINDOW);
        }
        self
    }
}

pub struct GitOutput {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
}

fn run(dir: &Path, args: &[&str], token: Option<&str>) -> AppResult<GitOutput> {
    let mut cmd = Command::new(git_bin());
    cmd.current_dir(dir)
        .args([
            "-c",
            "core.quotepath=false",
            "-c",
            "credential.helper=",
            "-c",
            "safe.directory=*",
        ])
        .args(args)
        .creation_flags_safe()
        .env("GIT_TERMINAL_PROMPT", "0");

    if let Some(t) = token {
        // Pass the token through a throwaway askpass script so it never lands on the command line
        // or in .git/config.
        let dir_tmp = std::env::temp_dir().join(format!("ideavault-askpass-{}", std::process::id()));
        std::fs::create_dir_all(&dir_tmp)?;
        let script = dir_tmp.join("askpass.bat");
        std::fs::write(&script, "@echo off\r\necho %IDEAVAULT_GIT_TOKEN%\r\n")?;
        cmd.env("GIT_ASKPASS", &script)
            .env("SSH_ASKPASS", &script)
            .env("IDEAVAULT_GIT_TOKEN", t);
    }

    let out = cmd.output()?;
    Ok(GitOutput {
        ok: out.status.success(),
        stdout: String::from_utf8_lossy(&out.stdout).trim().to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).trim().to_string(),
    })
}

fn run_ok(dir: &Path, args: &[&str], token: Option<&str>) -> AppResult<String> {
    let out = run(dir, args, token)?;
    if !out.ok {
        let msg = if out.stderr.is_empty() { out.stdout } else { out.stderr };
        return err(format!("git {} failed: {}", args.first().unwrap_or(&""), msg));
    }
    Ok(out.stdout)
}

pub fn is_repo(dir: &Path) -> bool {
    dir.join(".git").exists()
}

pub fn status(dir: &Path) -> GitStatus {
    let mut st = GitStatus {
        available: available(),
        ..Default::default()
    };
    if !st.available {
        st.error = Some("Git is not installed on this computer".into());
        return st;
    }
    if !is_repo(dir) {
        return st;
    }
    st.initialized = true;

    if let Ok(out) = run(dir, &["status", "--porcelain=v1", "-z"], None) {
        for entry in out.stdout.split('\0') {
            if entry.len() < 3 {
                continue;
            }
            let code = &entry[..2];
            let path = entry[3..].to_string();
            if code.contains('U') || code == "AA" || code == "DD" {
                st.has_conflicts = true;
            }
            if code.contains('?') {
                st.untracked.push(path);
            } else if code.trim() == "A" || code.starts_with("A") || code.starts_with("M ") || code.starts_with("R") {
                st.staged.push(path);
            } else {
                st.modified.push(path);
            }
        }
    }

    st.branch = run(dir, &["rev-parse", "--abbrev-ref", "HEAD"], None)
        .map(|o| o.stdout)
        .unwrap_or_default();
    st.remote = run(dir, &["remote", "get-url", "origin"], None)
        .map(|o| o.stdout)
        .unwrap_or_default();

    if let Ok(out) = run(
        dir,
        &["rev-list", "--left-right", "--count", "HEAD...@{upstream}"],
        None,
    ) {
        let mut parts = out.stdout.split_whitespace();
        st.ahead = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0);
        st.behind = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0);
    }

    if let Ok(out) = run(dir, &["log", "-1", "--pretty=%s"], None) {
        st.last_commit = out.stdout;
    }
    if let Ok(out) = run(dir, &["log", "-1", "--pretty=%cI"], None) {
        st.last_commit_at = out.stdout;
    }

    st.clean = st.modified.is_empty()
        && st.untracked.is_empty()
        && st.staged.is_empty()
        && st.ahead == 0
        && st.behind == 0;
    st
}

fn ensure_identity(dir: &Path) -> AppResult<()> {
    let name = run(dir, &["config", "user.name"], None).map(|o| o.stdout).unwrap_or_default();
    if name.trim().is_empty() {
        run_ok(dir, &["config", "user.name", "IdeaVault"], None)?;
    }
    let email = run(dir, &["config", "user.email"], None).map(|o| o.stdout).unwrap_or_default();
    if email.trim().is_empty() {
        run_ok(dir, &["config", "user.email", "ideavault@localhost"], None)?;
    }
    Ok(())
}

pub fn init(dir: &Path) -> AppResult<GitStatus> {
    if !available() {
        return err("Git is not installed on this computer. Install Git to enable backup.");
    }
    if !is_repo(dir) {
        run_ok(dir, &["init", "-b", "main"], None).or_else(|_| run_ok(dir, &["init"], None))?;
    }
    ensure_identity(dir)?;
    Ok(status(dir))
}

pub fn validate_remote(url: &str) -> AppResult<()> {
    let u = url.trim();
    let ok = u.starts_with("https://github.com/")
        || u.starts_with("git@github.com:")
        || u.starts_with("ssh://git@github.com/");
    if !ok {
        return err("Only GitHub remotes are supported (https://github.com/... or git@github.com:...)");
    }
    Ok(())
}

pub fn set_remote(dir: &Path, url: &str) -> AppResult<()> {
    validate_remote(url)?;
    let existing = run(dir, &["remote", "get-url", "origin"], None)
        .map(|o| o.stdout)
        .unwrap_or_default();
    if existing.is_empty() {
        run_ok(dir, &["remote", "add", "origin", url.trim()], None)?;
    } else {
        run_ok(dir, &["remote", "set-url", "origin", url.trim()], None)?;
    }
    Ok(())
}

pub fn stage_all(dir: &Path) -> AppResult<()> {
    run_ok(dir, &["add", "-A"], None)?;
    Ok(())
}

pub fn commit(dir: &Path, message: &str) -> AppResult<bool> {
    ensure_identity(dir)?;
    stage_all(dir)?;
    let staged = run(dir, &["diff", "--cached", "--name-only"], None)
        .map(|o| o.stdout)
        .unwrap_or_default();
    if staged.trim().is_empty() {
        return Ok(false);
    }
    run_ok(dir, &["commit", "-m", message], None)?;
    Ok(true)
}

pub fn push(dir: &Path, branch: &str, token: Option<&str>) -> AppResult<String> {
    let b = if branch.trim().is_empty() { "main" } else { branch.trim() };
    run_ok(dir, &["push", "-u", "origin", b], token)
}

pub fn pull(dir: &Path, branch: &str, token: Option<&str>) -> AppResult<String> {
    let b = if branch.trim().is_empty() { "main" } else { branch.trim() };
    let out = run(dir, &["pull", "--no-rebase", "--no-edit", "origin", b], token)?;
    if !out.ok {
        let combined = format!("{}\n{}", out.stdout, out.stderr);
        if combined.to_lowercase().contains("conflict") {
            let _ = run(dir, &["merge", "--abort"], None);
            return Err(crate::error::AppError::Msg(
                "Your local vault and the remote repository both changed the same files. \
                 IdeaVault restored your local version and did not overwrite anything. \
                 Push your changes first, or open the repository on GitHub to compare the two versions."
                    .to_string(),
            ));
        }
        return err(format!("git pull failed: {}", combined.trim()));
    }
    Ok(out.stdout)
}

pub fn log(dir: &Path, limit: usize) -> Vec<CommitEntry> {
    let n = format!("-{}", limit.clamp(1, 200));
    let out = run(
        dir,
        &["log", &n, "--pretty=%h%x1f%s%x1f%an%x1f%cI"],
        None,
    )
    .map(|o| o.stdout)
    .unwrap_or_default();
    out.lines()
        .filter_map(|line| {
            let mut parts = line.split('\u{1f}');
            Some(CommitEntry {
                hash: parts.next()?.to_string(),
                message: parts.next()?.to_string(),
                author: parts.next()?.to_string(),
                date: parts.next()?.to_string(),
            })
        })
        .collect()
}

pub fn clone_repo(url: &str, target: &Path, token: Option<&str>) -> AppResult<()> {
    validate_remote(url)?;
    if target.exists() {
        let empty = std::fs::read_dir(target)
            .map(|mut d| d.next().is_none())
            .unwrap_or(false);
        if !empty {
            return err("The local repository folder is not empty");
        }
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp_dir = std::env::temp_dir();
    let target_str = target.to_string_lossy().to_string();
    let out = run(&tmp_dir, &["clone", url, &target_str], token)?;
    if !out.ok {
        return err(format!("Clone failed: {}", out.stderr));
    }
    Ok(())
}
