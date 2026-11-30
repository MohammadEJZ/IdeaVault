use crate::error::{err, AppResult};
use crate::models::{GithubAccount, GithubRepo};

const SERVICE: &str = "ideavault";
const USER: &str = "github-token";
const API: &str = "https://api.github.com";

pub fn save_token(token: &str) -> AppResult<()> {
    let entry = keyring::Entry::new(SERVICE, USER)
        .map_err(|_| crate::error::AppError::Msg("Credential store unavailable".into()))?;
    entry
        .set_password(token.trim())
        .map_err(|e| crate::error::AppError::Msg(format!("Could not store the token securely: {e}")))
}

pub fn get_token() -> Option<String> {
    keyring::Entry::new(SERVICE, USER)
        .ok()
        .and_then(|e| e.get_password().ok())
        .filter(|t| !t.trim().is_empty())
}

pub fn clear_token() -> AppResult<()> {
    if let Ok(entry) = keyring::Entry::new(SERVICE, USER) {
        let _ = entry.delete_credential();
    }
    Ok(())
}

pub fn has_token() -> bool {
    get_token().is_some()
}

fn request_with(token: &str, method: &str, path: &str, body: Option<serde_json::Value>) -> AppResult<serde_json::Value> {
    let url = format!("{API}{path}");
    let mut req = match method {
        "POST" => ureq::post(&url),
        "PATCH" => ureq::patch(&url),
        "DELETE" => ureq::delete(&url),
        _ => ureq::get(&url),
    };
    req = req
        .set("Authorization", &format!("Bearer {token}"))
        .set("Accept", "application/vnd.github+json")
        .set("X-GitHub-Api-Version", "2022-11-28")
        .set("User-Agent", "IdeaVault");

    let result = match body {
        Some(b) => req.send_json(b),
        None => req.call(),
    };

    match result {
        Ok(resp) => resp
            .into_json::<serde_json::Value>()
            .map_err(|_| crate::error::AppError::Msg("Unexpected response from GitHub".into())),
        Err(ureq::Error::Status(code, resp)) => {
            let msg = resp
                .into_json::<serde_json::Value>()
                .ok()
                .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(|s| s.to_string()))
                .unwrap_or_else(|| format!("GitHub returned status {code}"));
            Err(crate::error::AppError::Msg(format!("GitHub: {msg}")))
        }
        Err(e) => Err(crate::error::AppError::Msg(format!(
            "Could not reach GitHub. Check your internet connection. ({e})"
        ))),
    }
}

pub fn account(token: &str) -> AppResult<GithubAccount> {
    let v = request_with(token, "GET", "/user", None)?;
    Ok(GithubAccount {
        login: v.get("login").and_then(|x| x.as_str()).unwrap_or("").into(),
        name: v.get("name").and_then(|x| x.as_str()).unwrap_or("").into(),
        avatar_url: v.get("avatar_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        html_url: v.get("html_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        scopes: v.get("scopes").map(|s| s.to_string()).unwrap_or_default(),
    })
}

pub fn list_repos(token: &str) -> AppResult<Vec<GithubRepo>> {
    let v = request_with(token, "GET", "/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator", None)?;
    let arr = v.as_array().cloned().unwrap_or_default();
    Ok(arr
        .into_iter()
        .map(|r| GithubRepo {
            name: r.get("name").and_then(|x| x.as_str()).unwrap_or("").into(),
            full_name: r.get("full_name").and_then(|x| x.as_str()).unwrap_or("").into(),
            private: r.get("private").and_then(|x| x.as_bool()).unwrap_or(true),
            html_url: r.get("html_url").and_then(|x| x.as_str()).unwrap_or("").into(),
            clone_url: r.get("clone_url").and_then(|x| x.as_str()).unwrap_or("").into(),
            default_branch: r.get("default_branch").and_then(|x| x.as_str()).unwrap_or("main").into(),
        })
        .collect())
}

pub fn create_repo(token: &str, name: &str, private: bool, description: &str) -> AppResult<GithubRepo> {
    let name = name.trim();
    if name.is_empty() || name.contains(' ') {
        return err("Repository name must not be empty or contain spaces");
    }
    let body = serde_json::json!({
        "name": name,
        "private": private,
        "description": description,
        "auto_init": false,
        "has_issues": false,
        "has_wiki": false,
        "has_projects": false,
    });
    let r = request_with(token, "POST", "/user/repos", Some(body))?;
    Ok(GithubRepo {
        name: r.get("name").and_then(|x| x.as_str()).unwrap_or(name).into(),
        full_name: r.get("full_name").and_then(|x| x.as_str()).unwrap_or("").into(),
        private: r.get("private").and_then(|x| x.as_bool()).unwrap_or(private),
        html_url: r.get("html_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        clone_url: r.get("clone_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        default_branch: r.get("default_branch").and_then(|x| x.as_str()).unwrap_or("main").into(),
    })
}

pub fn repo_info(token: &str, owner: &str, repo: &str) -> AppResult<GithubRepo> {
    let r = request_with(token, "GET", &format!("/repos/{owner}/{repo}"), None)?;
    Ok(GithubRepo {
        name: r.get("name").and_then(|x| x.as_str()).unwrap_or("").into(),
        full_name: r.get("full_name").and_then(|x| x.as_str()).unwrap_or("").into(),
        private: r.get("private").and_then(|x| x.as_bool()).unwrap_or(true),
        html_url: r.get("html_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        clone_url: r.get("clone_url").and_then(|x| x.as_str()).unwrap_or("").into(),
        default_branch: r.get("default_branch").and_then(|x| x.as_str()).unwrap_or("main").into(),
    })
}

/// GitHub's //api.github.com token header check that also reports the token owner.
pub fn validate(token: &str) -> AppResult<GithubAccount> {
    account(token)
}
