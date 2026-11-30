use crate::error::AppResult;
use crate::models::{IdeaInput, STATUSES};
use crate::repo;
use crate::vault::Vault;
use rusqlite::Connection;

struct SampleIdea {
    title: &'static str,
    description: &'static str,
    folder: &'static str,
    tags: &'static [&'static str],
    status: &'static str,
    content: &'static str,
}

const SAMPLES: &[SampleIdea] = &[
    SampleIdea {
        title: "Personal AI agent for file management",
        description: "A local agent that organizes downloads, renames documents and answers questions about my files.",
        folder: "Ideas/AI/AI Agents",
        tags: &["AI", "Automation", "Local-first"],
        status: "exploring",
        content: r#"## The problem

My Downloads folder is a graveyard. Every week I move the same hundred files around and I still
cannot find the invoice from March.

## The idea

A desktop agent that watches a folder, classifies each new file and proposes a destination.
It runs **locally** — nothing leaves the machine — and every action is reversible.

- Watch `~/Downloads` and `~/Desktop`
- Classify by content, not just extension
- Show a review queue before moving anything
- Keep a full undo log

> The agent should suggest, not decide. Trust is built by being reversible.

## Open questions

| Question | Why it matters |
| --- | --- |
| Which model size is good enough? | Needs to run on a normal laptop |
| How to handle duplicates? | Hash the content, keep the newest copy |
"#,
    },
    SampleIdea {
        title: "ایده: دستیار هوشمند مدیریت پروژه‌های شخصی",
        description: "یک اپلیکیشن دسکتاپ محلی که پروژه‌ها را جمع می‌کند، اولویت می‌دهد و پیشرفت را نشان می‌دهد.",
        folder: "Ideas/AI",
        tags: &["AI", "Persian", "Productivity"],
        status: "planned",
        content: r#"## مسئله

هر هفته چند پروژه جدید شروع می‌کنم و هیچ‌کدام تمام نمی‌شوند. ابزارهای فعلی برای تیم ساخته شده‌اند، نه برای یک نفر.

## ایده من این است که یک اپلیکیشن هوشمند برای مدیریت پروژه‌های شخصی بسازم

این برنامه باید:

1. هر پروژه را با یک جمله توضیح دهد
2. هر روز فقط سه کار پیشنهاد بدهد
3. همه داده‌ها را روی کامپیوتر خودم نگه دارد

## ترکیب فارسی و English

ساخت یک AI Agent برای مدیریت فایل‌های کامپیوتر با Python و Claude — این نمونه نشان می‌دهد متن فارسی و انگلیسی می‌توانند در یک پاراگراف کنار هم باشند.

- ✅ بدون نیاز به اینترنت
- ✅ خروجی Markdown
- ⏳ همگام‌سازی با GitHub
"#,
    },
    SampleIdea {
        title: "Local-first SaaS: the offline invoicing tool",
        description: "Invoicing for freelancers that works on a plane and syncs when you land.",
        folder: "Ideas/Business/SaaS",
        tags: &["Business", "SaaS", "Local-first"],
        status: "in_progress",
        content: r#"## Positioning

Every invoicing tool is a web app that breaks the moment the train enters a tunnel.
Freelancers work everywhere. Make the local-first version.

## Milestones

- [x] Define the file format (JSON + PDF export)
- [x] Offline-first sync model
- [ ] Pilot with 5 freelancers
- [ ] Pricing page

## Notes

Price per seat, not per invoice. The promise is *your data stays yours*.
"#,
    },
    SampleIdea {
        title: "Desktop app: IdeaVault itself",
        description: "The vault you are reading this in — capture, organize and back up ideas as Markdown.",
        folder: "Ideas/Software/Desktop Applications",
        tags: &["Software", "Tauri", "Design"],
        status: "completed",
        content: r#"## What it does

Captures ideas in seconds, keeps them in folders, writes every idea as portable Markdown and
can back the whole vault up to a private GitHub repository.

## Principles

1. **Local first** — no account, no server, no telemetry.
2. **Portable** — plain `.md` files you can open in any editor.
3. **Fast** — keyboard first, `Ctrl + Shift + Space` from anywhere.

## Stack

- Tauri 2 + Rust
- React + TypeScript
- SQLite with FTS5
"#,
    },
    SampleIdea {
        title: "Automated reading digest",
        description: "A weekly email to myself that summarizes what I saved, grouped by topic.",
        folder: "Ideas/AI/Automation",
        tags: &["Automation", "AI"],
        status: "on_hold",
        content: r#"## Idea

Every Sunday: read my saved articles, cluster them, write a 300-word digest, email it.

## Why it stalled

The clustering step was fine; the *reading* step was the bottleneck. Worth revisiting with a
better summarizer.

- Collect links with a share target
- Store text locally, never the full page
- Generate the digest on Friday night
"#,
    },
    SampleIdea {
        title: "Weekend project: handmade map lamp",
        description: "A wooden lamp where the light shines through a laser-cut city map.",
        folder: "Ideas/Personal",
        tags: &["Personal", "Craft"],
        status: "exploring",
        content: r#"## Materials

- 3 mm plywood
- Warm LED strip, 2700K
- Diffuser paper

## Steps

1. Pick a city, export the street network
2. Simplify the lines until they read as a map
3. Laser cut and stack three layers

Cover image: none yet — sketch lives in the notebook.
"#,
    },
    SampleIdea {
        title: "Research: how people actually file their notes",
        description: "Small study of 20 people's note-taking habits, to understand why folders fail.",
        folder: "Ideas/Research",
        tags: &["Research", "Knowledge"],
        status: "inbox",
        content: r#"## Hypothesis

People abandon folder hierarchies because filing is a decision, and decisions cost energy.

## Method

- 20 interviews, 30 minutes each
- Ask them to find three things they wrote a year ago
- Record where they searched first

## Draft questions

1. When did you last move a note into a folder?
2. What do you do with a note that fits nowhere?
"#,
    },
];

pub fn install(conn: &Connection, vault: &Vault) -> AppResult<i64> {
    let mut created = 0;
    for s in SAMPLES {
        // Skip samples that already exist (title match), so re-running is safe.
        let exists: bool = conn
            .query_row(
                "SELECT 1 FROM ideas WHERE title = ?1 AND is_sample = 1",
                [s.title],
                |_| Ok(true),
            )
            .unwrap_or(false);
        if exists {
            continue;
        }
        // Build the folder path.
        let mut parent: Option<String> = None;
        for part in s.folder.split('/') {
            if part == "Ideas" {
                continue;
            }
            let existing: Option<String> = conn
                .query_row(
                    "SELECT id FROM folders WHERE name = ?1 AND parent_id IS ?2",
                    rusqlite::params![part, parent],
                    |r| r.get(0),
                )
                .ok();
            parent = Some(match existing {
                Some(id) => id,
                None => repo::create_folder(conn, part, parent.clone(), None)?.id,
            });
        }

        let status = if STATUSES.contains(&s.status) { s.status } else { "inbox" };
        let input = IdeaInput {
            title: Some(s.title.to_string()),
            description: Some(s.description.to_string()),
            content: Some(s.content.to_string()),
            folder_id: parent,
            status: Some(status.to_string()),
            tags: Some(s.tags.iter().map(|t| t.to_string()).collect()),
            ..Default::default()
        };
        let idea = repo::create_idea(conn, vault, &input, true)?;
        if created == 0 {
            // Pin one favourite so the dashboard has content to show.
            let fav = IdeaInput {
                favorite: Some(true),
                ..Default::default()
            };
            let _ = repo::update_idea(conn, vault, &idea.id, &fav)?;
        }
        created += 1;
    }
    Ok(created)
}
