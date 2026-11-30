use crate::models::Idea;
use std::collections::BTreeMap;

fn yaml_quote(v: &str) -> String {
    let escaped = v.replace('\\', "\\\\").replace('"', "\\\"");
    format!("\"{}\"", escaped)
}

fn yaml_unquote(v: &str) -> String {
    let t = v.trim();
    let t = t
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .unwrap_or(t);
    t.replace("\\\"", "\"").replace("\\\\", "\\")
}

/// Serialize an idea to portable Markdown with YAML frontmatter.
pub fn to_markdown(idea: &Idea, folder_path: &str) -> String {
    let mut s = String::new();
    s.push_str("---\n");
    s.push_str(&format!("id: {}\n", yaml_quote(&idea.id)));
    s.push_str(&format!("title: {}\n", yaml_quote(&idea.title)));
    if !idea.description.is_empty() {
        s.push_str(&format!("description: {}\n", yaml_quote(&idea.description)));
    }
    s.push_str(&format!("created: {}\n", yaml_quote(&idea.created_at)));
    s.push_str(&format!("updated: {}\n", yaml_quote(&idea.updated_at)));
    s.push_str(&format!("status: {}\n", yaml_quote(&idea.status)));
    if let Some(p) = &idea.priority {
        if !p.is_empty() {
            s.push_str(&format!("priority: {}\n", yaml_quote(p)));
        }
    }
    if let Some(k) = &idea.kind {
        if !k.is_empty() {
            s.push_str(&format!("kind: {}\n", yaml_quote(k)));
        }
    }
    if idea.tags.is_empty() {
        s.push_str("tags: []\n");
    } else {
        s.push_str("tags:\n");
        for t in &idea.tags {
            s.push_str(&format!("  - {}\n", yaml_quote(&t.name)));
        }
    }
    s.push_str(&format!("folder: {}\n", yaml_quote(folder_path)));
    s.push_str(&format!("favorite: {}\n", idea.favorite));
    s.push_str(&format!("archived: {}\n", idea.archived));
    if let Some(c) = &idea.cover_image {
        if !c.is_empty() {
            s.push_str(&format!("cover: {}\n", yaml_quote(c)));
        }
    }
    if idea.attachments.is_empty() {
        s.push_str("attachments: []\n");
    } else {
        s.push_str("attachments:\n");
        for a in &idea.attachments {
            s.push_str(&format!("  - path: {}\n", yaml_quote(&a.rel_path)));
            s.push_str(&format!("    name: {}\n", yaml_quote(&a.filename)));
            s.push_str(&format!("    size: {}\n", a.size));
            s.push_str(&format!("    sha256: {}\n", yaml_quote(&a.sha256)));
        }
    }
    s.push_str("generator: IdeaVault\n");
    s.push_str("---\n\n");
    s.push_str(&idea.content);
    if !idea.content.ends_with('\n') {
        s.push('\n');
    }
    s
}

#[derive(Debug, Default, Clone)]
pub struct ParsedIdea {
    pub id: Option<String>,
    pub title: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub kind: Option<String>,
    pub folder: Option<String>,
    pub tags: Vec<String>,
    pub favorite: bool,
    pub archived: bool,
    pub cover: Option<String>,
    pub body: String,
}

/// Parse a portable Markdown idea file. Tolerant of hand-edited files.
pub fn parse_markdown(raw: &str) -> ParsedIdea {
    let mut out = ParsedIdea::default();
    let text = raw.strip_prefix('\u{feff}').unwrap_or(raw).replace("\r\n", "\n");
    let mut body = text.as_str();
    let mut front = BTreeMap::new();
    let mut list_key: Option<String> = None;

    if let Some(rest) = text.strip_prefix("---\n") {
        if let Some(end) = rest.find("\n---") {
            let header = &rest[..end];
            body = rest[end + 4..].trim_start_matches('\n');
            for line in header.lines() {
                if line.trim().is_empty() {
                    continue;
                }
                if let Some(item) = line.trim_start().strip_prefix("- ") {
                    if let Some(k) = &list_key {
                        if k == "tags" {
                            let v = yaml_unquote(item);
                            if !v.is_empty() {
                                out.tags.push(v);
                            }
                        }
                    }
                    continue;
                }
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim().to_lowercase();
                    let val = v.trim();
                    if val.is_empty() {
                        list_key = Some(key);
                        continue;
                    }
                    list_key = None;
                    front.insert(key, yaml_unquote(val));
                }
            }
        }
    }

    // Inline flow list: tags: [a, b]
    if let Some(v) = front.get("tags") {
        let v = v.trim();
        if v.starts_with('[') && v.ends_with(']') {
            for part in v[1..v.len() - 1].split(',') {
                let p = part.trim().trim_matches('"').trim();
                if !p.is_empty() {
                    out.tags.push(p.to_string());
                }
            }
        } else if !v.is_empty() {
            out.tags.push(v.to_string());
        }
    }

    out.id = front.get("id").cloned();
    out.title = front.get("title").cloned();
    out.description = front.get("description").cloned();
    out.status = front.get("status").cloned();
    out.priority = front.get("priority").cloned();
    out.kind = front.get("kind").cloned();
    out.folder = front.get("folder").cloned();
    out.cover = front.get("cover").cloned();
    out.favorite = front
        .get("favorite")
        .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
        .unwrap_or(false);
    out.archived = front
        .get("archived")
        .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
        .unwrap_or(false);
    out.body = body.trim_start_matches('\n').to_string();

    if out.title.is_none() {
        // Fall back to the first Markdown heading.
        for line in out.body.lines().take(20) {
            if let Some(t) = line.strip_prefix("# ") {
                out.title = Some(t.trim().to_string());
                break;
            }
        }
    }
    out
}

/// Strip markdown punctuation for compact previews.
pub fn plain_excerpt(md: &str, limit: usize) -> String {
    let mut out = String::with_capacity(limit + 16);
    let mut in_code = false;
    for line in md.lines() {
        let l = line.trim();
        if l.starts_with("```") {
            in_code = !in_code;
            continue;
        }
        if in_code || l.is_empty() {
            continue;
        }
        let mut clean = l.trim_start_matches('#').trim().to_string();
        if clean.starts_with("- ") || clean.starts_with("* ") || clean.starts_with("> ") {
            clean = clean[2..].to_string();
        }
        clean = clean
            .replace("**", "")
            .replace("__", "")
            .replace("`", "")
            .replace("![", "")
            .replace("](", " ");
        out.push(' ');
        out.push_str(&clean);
        if out.chars().count() > limit {
            break;
        }
    }
    let trimmed: String = out.trim().chars().take(limit).collect();
    trimmed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_frontmatter() {
        let raw = "---\nid: \"idea_1\"\ntitle: \"My Idea\"\nstatus: \"exploring\"\ntags:\n  - \"AI\"\n  - \"ساخت\"\nfavorite: true\nfolder: \"AI/Agents\"\n---\n\n# Body\n\nHello **world**\n";
        let p = parse_markdown(raw);
        assert_eq!(p.id.unwrap(), "idea_1");
        assert_eq!(p.title.unwrap(), "My Idea");
        assert_eq!(p.tags.len(), 2);
        assert!(p.favorite);
        assert!(p.body.contains("Hello **world**"));
    }

    #[test]
    fn handles_plain_markdown() {
        let p = parse_markdown("# Just a title\n\ntext");
        assert_eq!(p.title.unwrap(), "Just a title");
    }
}
