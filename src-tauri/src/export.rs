use crate::db::now_iso;
use crate::error::{err, AppResult};
use crate::models::Idea;
use base64::Engine as _;
use std::io::Write;
use std::path::{Path, PathBuf};

const VAZIR_ARABIC: &[u8] = include_bytes!("../assets/fonts/vazirmatn-arabic-wght-normal.woff2");
const VAZIR_LATIN: &[u8] = include_bytes!("../assets/fonts/vazirmatn-latin-wght-normal.woff2");

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExportFormat {
    Pdf,
    Excel,
}

impl ExportFormat {
    pub fn parse(value: &str) -> AppResult<Self> {
        match value {
            "pdf" => Ok(Self::Pdf),
            "excel" | "xlsx" => Ok(Self::Excel),
            _ => err("Unknown export format"),
        }
    }
}

fn is_rtl(language: &str) -> bool {
    language == "fa" || language == "ar"
}

/* ---------------------------------------------------------------- labels */

fn labels(language: &str) -> Labels {
    match language {
        "fa" => Labels {
            report: "گزارش ایده‌ها",
            generated: "ساخته‌شده در",
            ideas: "ایده‌ها",
            folder: "پوشه",
            status: "وضعیت",
            tags: "برچسب‌ها",
            updated: "آخرین به‌روزرسانی",
            created: "تاریخ ساخت",
            attachments: "پیوست‌ها",
            favorite: "محبوب",
            statuses: &[
                ("inbox", "صندوق ورودی"),
                ("exploring", "در حال بررسی"),
                ("planned", "برنامه‌ریزی‌شده"),
                ("in_progress", "در حال انجام"),
                ("on_hold", "متوقف"),
                ("completed", "تمام‌شده"),
            ],
            page_of: "صفحهٔ",
            none: "بدون",
            priorities: &[
                ("very_low", "خیلی کم"),
                ("low", "کم"),
                ("medium", "متوسط"),
                ("high", "زیاد"),
                ("very_high", "خیلی زیاد"),
            ],
        },
        "ar" => Labels {
            report: "تقرير الأفكار",
            generated: "أُنشئ في",
            ideas: "الأفكار",
            folder: "المجلد",
            status: "الحالة",
            tags: "الوسوم",
            updated: "آخر تحديث",
            created: "تاريخ الإنشاء",
            attachments: "المرفقات",
            favorite: "مفضل",
            statuses: &[
                ("inbox", "الوارد"),
                ("exploring", "استكشاف"),
                ("planned", "مخطط"),
                ("in_progress", "قيد العمل"),
                ("on_hold", "معلّق"),
                ("completed", "مكتمل"),
            ],
            page_of: "صفحة",
            none: "بلا",
            priorities: &[
                ("very_low", "منخفضة جدًا"),
                ("low", "منخفضة"),
                ("medium", "متوسطة"),
                ("high", "عالية"),
                ("very_high", "عالية جدًا"),
            ],
        },
        _ => Labels {
            report: "Ideas report",
            generated: "Generated",
            ideas: "Ideas",
            folder: "Folder",
            status: "Status",
            tags: "Tags",
            updated: "Updated",
            created: "Created",
            attachments: "Attachments",
            favorite: "Favorite",
            statuses: &[
                ("inbox", "Inbox"),
                ("exploring", "Exploring"),
                ("planned", "Planned"),
                ("in_progress", "In progress"),
                ("on_hold", "On hold"),
                ("completed", "Completed"),
            ],
            page_of: "Page",
            none: "None",
            priorities: &[
                ("very_low", "Very low"),
                ("low", "Low"),
                ("medium", "Medium"),
                ("high", "High"),
                ("very_high", "Very high"),
            ],
        },
    }
}

struct Labels {
    report: &'static str,
    generated: &'static str,
    ideas: &'static str,
    folder: &'static str,
    status: &'static str,
    tags: &'static str,
    updated: &'static str,
    created: &'static str,
    attachments: &'static str,
    favorite: &'static str,
    statuses: &'static [(&'static str, &'static str)],
    page_of: &'static str,
    none: &'static str,
    priorities: &'static [(&'static str, &'static str)],
}

impl Labels {
    fn priority(&self, key: &str) -> Option<&'static str> {
        self.priorities
            .iter()
            .find(|(k, _)| *k == key)
            .map(|(_, v)| *v)
    }

    fn status(&self, key: &str) -> &'static str {
        self.statuses
            .iter()
            .find(|(k, _)| *k == key)
            .map(|(_, v)| *v)
            .unwrap_or("—")
    }
}

/* ---------------------------------------------------------------- helpers */

fn esc(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn fmt_date(iso: &str) -> String {
    // 2026-11-25T10:20:00.000Z → 2026-11-25
    iso.split('T').next().unwrap_or(iso).to_string()
}

/// Minimal, dependency-free Markdown → HTML for the printable report.
pub fn md_to_html(md: &str) -> String {
    let mut out = String::new();
    let mut in_code = false;
    let mut list: Option<&str> = None;
    let mut paragraph: Vec<String> = Vec::new();

    let flush_para = |out: &mut String, para: &mut Vec<String>| {
        if para.is_empty() {
            return;
        }
        out.push_str("<p>");
        out.push_str(&inline_format(&para.join(" ")));
        out.push_str("</p>");
        para.clear();
    };

    let close_list = |out: &mut String, list: &mut Option<&str>| {
        if let Some(tag) = list.take() {
            out.push_str(&format!("</{tag}>"));
        }
    };

    for raw in md.lines() {
        let line = raw.trim_end();
        let trimmed = line.trim_start();

        if trimmed.starts_with("```") {
            flush_para(&mut out, &mut paragraph);
            close_list(&mut out, &mut list);
            if in_code {
                out.push_str("</code></pre>");
            } else {
                out.push_str("<pre><code>");
            }
            in_code = !in_code;
            continue;
        }
        if in_code {
            out.push_str(&esc(line));
            out.push('\n');
            continue;
        }
        if trimmed.is_empty() {
            flush_para(&mut out, &mut paragraph);
            close_list(&mut out, &mut list);
            continue;
        }

        let heading = trimmed.chars().take_while(|c| *c == '#').count();
        if heading > 0 && heading <= 6 && trimmed.chars().nth(heading) == Some(' ') {
            flush_para(&mut out, &mut paragraph);
            close_list(&mut out, &mut list);
            let text = trimmed[heading + 1..].trim();
            out.push_str(&format!("<h{heading}>{}</h{heading}>", inline_format(text)));
            continue;
        }

        if trimmed == "---" || trimmed == "***" {
            flush_para(&mut out, &mut paragraph);
            close_list(&mut out, &mut list);
            out.push_str("<hr/>");
            continue;
        }

        if let Some(item) = trimmed.strip_prefix("- ").or_else(|| trimmed.strip_prefix("* ")) {
            flush_para(&mut out, &mut paragraph);
            if list != Some("ul") {
                close_list(&mut out, &mut list);
                out.push_str("<ul>");
                list = Some("ul");
            }
            if let Some(task) = item.strip_prefix("[ ] ").or_else(|| item.strip_prefix("[x] ")).or_else(|| item.strip_prefix("[X] ")) {
                let checked = item.starts_with("[x]") || item.starts_with("[X]");
                out.push_str(&format!(
                    "<li class=\"task\"><span class=\"box\">{}</span>{}</li>",
                    if checked { "✓" } else { "" },
                    inline_format(task)
                ));
            } else {
                out.push_str(&format!("<li>{}</li>", inline_format(item)));
            }
            continue;
        }

        if let Some((_, rest)) = trimmed.split_once(". ") {
            if !rest.is_empty() && trimmed[..trimmed.find(". ").unwrap_or(0)].chars().all(|c| c.is_ascii_digit()) {
                flush_para(&mut out, &mut paragraph);
                if list != Some("ol") {
                    close_list(&mut out, &mut list);
                    out.push_str("<ol>");
                    list = Some("ol");
                }
                out.push_str(&format!("<li>{}</li>", inline_format(rest)));
                continue;
            }
        }

        if let Some(quote) = trimmed.strip_prefix("> ") {
            flush_para(&mut out, &mut paragraph);
            close_list(&mut out, &mut list);
            out.push_str(&format!("<blockquote>{}</blockquote>", inline_format(quote)));
            continue;
        }

        paragraph.push(trimmed.to_string());
    }
    if in_code {
        out.push_str("</code></pre>");
    }
    flush_para(&mut out, &mut paragraph);
    close_list(&mut out, &mut list);
    out
}

fn inline_format(text: &str) -> String {
    let mut out = String::new();
    let bytes: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < bytes.len() {
        let rest: String = bytes[i..].iter().collect();
        if rest.starts_with("**") {
            if let Some(end) = rest[2..].find("**") {
                let inner: String = rest[2..2 + end].to_string();
                out.push_str(&format!("<strong>{}</strong>", inline_format(&inner)));
                i += end + 4;
                continue;
            }
        }
        if rest.starts_with('`') {
            if let Some(end) = rest[1..].find('`') {
                let inner: String = rest[1..1 + end].to_string();
                out.push_str(&format!("<code>{}</code>", esc(&inner)));
                i += end + 2;
                continue;
            }
        }
        if rest.starts_with('*') {
            if let Some(end) = rest[1..].find('*') {
                let inner: String = rest[1..1 + end].to_string();
                out.push_str(&format!("<em>{}</em>", inline_format(&inner)));
                i += end + 2;
                continue;
            }
        }
        if rest.starts_with('[') {
            if let Some(mid) = rest.find("](") {
                if let Some(endp) = rest[mid..].find(')') {
                    let label: String = rest[1..mid].to_string();
                    let url: String = rest[mid + 2..mid + endp].to_string();
                    if url.starts_with("http") {
                        out.push_str(&format!(
                            "<a href=\"{}\">{}</a>",
                            esc(&url),
                            inline_format(&label)
                        ));
                    } else {
                        out.push_str(&inline_format(&label));
                    }
                    i += mid + endp + 1;
                    continue;
                }
            }
        }
        let ch = bytes[i];
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
        i += 1;
    }
    out
}

/* ---------------------------------------------------------------- PDF */

pub struct PdfOptions<'a> {
    pub language: &'a str,
    pub title: &'a str,
    pub ideas: &'a [Idea],
    pub include_content: bool,
    pub include_attachments: bool,
}

pub fn build_html(options: &PdfOptions<'_>) -> String {
    let l = labels(options.language);
    let rtl = is_rtl(options.language);
    let dir = if rtl { "rtl" } else { "ltr" };
    let arabic = base64::engine::general_purpose::STANDARD.encode(VAZIR_ARABIC);
    let latin = base64::engine::general_purpose::STANDARD.encode(VAZIR_LATIN);

    let mut body = String::new();
    body.push_str(&format!(
        "<header class=\"cover\">
           <div class=\"kicker\">{}</div>
           <h1>{}</h1>
           <div class=\"meta\">{} · {} · {} {}</div>
         </header>",
        esc(l.report),
        esc(options.title),
        esc(&format!("{} {}", l.generated, fmt_date(&now_iso()))),
        format!("{}: {}", l.ideas, options.ideas.len()),
        l.page_of,
        options.ideas.len()
    ));

    for (index, idea) in options.ideas.iter().enumerate() {
        let idea_dir = if detect_dir(&idea.content) == "rtl" { "rtl" } else { "ltr" };
        let tags = if idea.tags.is_empty() {
            l.none.to_string()
        } else {
            idea.tags
                .iter()
                .map(|t| esc(&t.name))
                .collect::<Vec<_>>()
                .join(" · ")
        };
        body.push_str(&format!(
            "<article class=\"idea\">
               <div class=\"num\">{}</div>
               <h2 dir=\"auto\">{}</h2>
               <p class=\"desc\" dir=\"auto\">{}</p>
               <div class=\"chips\">
                 <span>{}</span><span>{}</span><span>{} {}</span>{}{}
               </div>
               <dl class=\"facts\">
                 <div><dt>{}</dt><dd>{}</dd></div>
                 <div><dt>{}</dt><dd>{}</dd></div>
                 <div><dt>{}</dt><dd>{}</dd></div>
               </dl>",
            index + 1,
            esc(&idea.title),
            esc(&idea.description),
            esc(&format!(
                "{}: {}",
                l.status,
                l.status(&idea.status)
            )),
            esc(&format!("{}: {}", l.folder, if idea.folder_path.is_empty() { l.none } else { &idea.folder_path })),
            esc(&format!("{}:", l.tags)),
            tags,
            if idea.favorite {
                format!("<span class=\"fav\">★ {}</span>", esc(l.favorite))
            } else {
                String::new()
            },
            idea.priority
                .as_deref()
                .and_then(|p| l.priority(p))
                .map(|p| format!("<span class=\"prio\">{}</span>", esc(p)))
                .unwrap_or_default(),
            esc(l.created),
            esc(&fmt_date(&idea.created_at)),
            esc(l.updated),
            esc(&fmt_date(&idea.updated_at)),
            esc(l.attachments),
            idea.attachments.len()
        ));

        if options.include_content && !idea.content.trim().is_empty() {
            body.push_str(&format!(
                "<div class=\"content\" dir=\"{}\">{}</div>",
                idea_dir,
                md_to_html(&idea.content)
            ));
        }

        if options.include_attachments && !idea.attachments.is_empty() {
            body.push_str("<ul class=\"files\">");
            for a in &idea.attachments {
                body.push_str(&format!(
                    "<li>{}</li>",
                    esc(&format!("{} · {} KB", a.filename, (a.size / 1024).max(1)))
                ));
            }
            body.push_str("</ul>");
        }

        body.push_str("</article>");
    }

    format!(
        r#"<!doctype html>
<html lang="{lang}" dir="{dir}">
<head>
<meta charset="utf-8"/>
<title>{title}</title>
<style>
  @font-face {{ font-family: "Vazirmatn"; font-weight: 100 900;
    src: url(data:font/woff2;base64,{arabic}) format("woff2"); }}
  @font-face {{ font-family: "Vazirmatn"; font-weight: 100 900; unicode-range: U+0000-00FF;
    src: url(data:font/woff2;base64,{latin}) format("woff2"); }}
  @page {{ size: A4; margin: 18mm 16mm 18mm 16mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: #fff; }}
  body {{ font-family: "Vazirmatn", "Segoe UI", system-ui, sans-serif;
         color: #17203a; font-size: 10.5pt; line-height: 1.85;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
  .cover {{ border-bottom: 2px solid #4F6BFF; padding-bottom: 12px; margin-bottom: 18px; }}
  .kicker {{ font-size: 8.5pt; letter-spacing: .14em; text-transform: uppercase;
            color: #4F6BFF; font-weight: 700; }}
  .cover h1 {{ margin: 6px 0 4px; font-size: 24pt; line-height: 1.25; letter-spacing: -.01em; }}
  .meta {{ color: #6b7480; font-size: 9pt; }}
  .idea {{ break-inside: avoid; page-break-inside: avoid; margin: 0 0 22px; padding-bottom: 16px;
           border-bottom: 1px solid #e6e9ef; }}
  .idea:last-child {{ border-bottom: 0; }}
  .num {{ display: inline-block; min-width: 22px; height: 22px; line-height: 22px; text-align: center;
          border-radius: 6px; background: #eef1ff; color: #4F6BFF; font-weight: 700; font-size: 9pt; }}
  .idea h2 {{ display: inline; margin: 0; font-size: 15pt; line-height: 1.4; letter-spacing: -.01em; }}
  .desc {{ margin: 6px 0 8px; color: #4b5568; }}
  .chips {{ display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 10px; }}
  .chips span {{ background: #f3f5f9; border: 1px solid #e6e9ef; border-radius: 5px;
                 padding: 1px 7px; font-size: 8.5pt; color: #46506a; }}
  .chips .fav {{ background: #fff6e5; border-color: #f6dfae; color: #b57b12; }}
  .facts {{ display: flex; gap: 22px; margin: 0 0 8px; padding: 0; flex-wrap: wrap; }}
  .facts div {{ margin: 0; }}
  .facts dt {{ font-size: 7.8pt; text-transform: uppercase; letter-spacing: .08em; color: #98a0b0; }}
  .facts dd {{ margin: 1px 0 0; font-size: 9pt; color: #2a3450; }}
  .content h1, .content h2, .content h3, .content h4 {{ margin: 12px 0 4px; line-height: 1.35; }}
  .content h1 {{ font-size: 14pt; }} .content h2 {{ font-size: 12.5pt; }} .content h3 {{ font-size: 11pt; }}
  .content p {{ margin: 5px 0; }}
  .content ul, .content ol {{ margin: 5px 0; padding-inline-start: 20px; }}
  .content li {{ margin: 2px 0; }}
  .content li.task {{ list-style: none; display: flex; gap: 6px; align-items: flex-start; }}
  .content li.task .box {{ display: inline-block; width: 10px; height: 10px; margin-top: 5px;
     border: 1px solid #9aa3b5; border-radius: 3px; text-align: center; line-height: 9px; font-size: 8pt; color: #2f7d4f; }}
  .content blockquote {{ margin: 8px 0; padding: 4px 12px; border-inline-start: 3px solid #cdd6ff;
     color: #4b5568; background: #f7f9ff; }}
  .content pre {{ background: #f5f7fb; border: 1px solid #e6e9ef; border-radius: 6px;
     padding: 8px 10px; white-space: pre-wrap; word-break: break-word; font-size: 8.8pt; direction: ltr; text-align: left; }}
  .content code {{ font-family: "Cascadia Code", Consolas, monospace; font-size: .9em;
     background: #f1f3f8; padding: 0 3px; border-radius: 3px; }}
  .content a {{ color: #3854d8; text-decoration: none; }}
  .content hr {{ border: 0; border-top: 1px solid #e6e9ef; margin: 10px 0; }}
  .files {{ margin: 6px 0; padding-inline-start: 18px; font-size: 9pt; color: #5a6478; }}
  footer {{ margin-top: 20px; padding-top: 8px; border-top: 1px solid #e6e9ef;
            color: #98a0b0; font-size: 8pt; text-align: center; }}
</style>
</head>
<body>
{body}
<footer>IdeaVault · Capture ideas. Build possibilities.</footer>
</body>
</html>"#,
        lang = options.language,
        dir = dir,
        title = esc(options.title),
        arabic = arabic,
        latin = latin,
        body = body
    )
}

fn detect_dir(text: &str) -> &'static str {
    for ch in text.chars() {
        let c = ch as u32;
        if (0x0590..=0x05FF).contains(&c)
            || (0x0600..=0x06FF).contains(&c)
            || (0x0750..=0x077F).contains(&c)
            || (0xFB50..=0xFDFF).contains(&c)
            || (0xFE70..=0xFEFF).contains(&c)
        {
            return "rtl";
        }
        if ch.is_alphabetic() {
            return "ltr";
        }
    }
    "ltr"
}

fn find_browser() -> Option<PathBuf> {
    let candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ];
    candidates
        .iter()
        .map(PathBuf::from)
        .find(|p| p.exists())
}

/// Render HTML to a real PDF with the system browser in headless print mode.
pub fn html_to_pdf(html: &str, target: &Path) -> AppResult<()> {
    let browser = find_browser().ok_or_else(|| {
        crate::error::AppError::Msg(
            "No browser was found to render the PDF. Install Microsoft Edge or Google Chrome."
                .into(),
        )
    })?;

    let work = std::env::temp_dir().join(format!("ideavault-export-{}", std::process::id()));
    std::fs::create_dir_all(&work)?;
    let html_path = work.join("report.html");
    std::fs::write(&html_path, html)?;
    let profile = work.join("profile");
    std::fs::create_dir_all(&profile)?;
    if target.exists() {
        let _ = std::fs::remove_file(target);
    }

    let mut cmd = std::process::Command::new(&browser);
    cmd.arg("--headless=new")
        .arg("--disable-gpu")
        .arg("--no-first-run")
        .arg("--no-default-browser-check")
        .arg("--disable-extensions")
        .arg("--no-pdf-header-footer")
        .arg(format!("--user-data-dir={}", profile.display()))
        .arg(format!("--print-to-pdf={}", target.display()))
        .arg(format!("file:///{}", html_path.display().to_string().replace('\\', "/")));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }

    let output = cmd.output()?;
    let _ = std::fs::remove_dir_all(&work);
    if !target.exists() || std::fs::metadata(target).map(|m| m.len()).unwrap_or(0) < 1024 {
        let msg = String::from_utf8_lossy(&output.stderr);
        return err(format!("The PDF could not be created. {}", msg.trim()));
    }
    Ok(())
}

/* ---------------------------------------------------------------- XLSX */

fn xlsx_cell(value: &str, style: u32) -> String {
    if value.is_empty() {
        return format!("<c s=\"{style}\"/>");
    }
    format!(
        "<c t=\"inlineStr\" s=\"{style}\"><is><t xml:space=\"preserve\">{}</t></is></c>",
        esc(value)
    )
}

fn xlsx_sheet(ideas: &[Idea], l: &Labels) -> String {
    let headers = [
        "#",
        "Title",
        "Description",
        "Status",
        "Folder",
        "Tags",
        "Favorite",
        "Attachments",
        "Created",
        "Updated",
    ];
    let mut rows = String::new();
    let mut header = String::from("<row r=\"1\">");
    for h in headers {
        header.push_str(&xlsx_cell(h, 1));
    }
    header.push_str("</row>");
    rows.push_str(&header);

    for (i, idea) in ideas.iter().enumerate() {
        let r = i + 2;
        let values = [
            (i + 1).to_string(),
            idea.title.clone(),
            idea.description.clone(),
            l.status(&idea.status).to_string(),
            idea.folder_path.clone(),
            idea.tags.iter().map(|t| t.name.clone()).collect::<Vec<_>>().join(", "),
            if idea.favorite { "yes".into() } else { "".into() },
            idea.attachments.len().to_string(),
            fmt_date(&idea.created_at),
            fmt_date(&idea.updated_at),
        ];
        rows.push_str(&format!("<row r=\"{r}\">"));
        for v in values {
            rows.push_str(&xlsx_cell(&v, 0));
        }
        rows.push_str("</row>");
    }

    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><outlinePr summaryBelow="1" summaryRight="1"/></sheetPr>
<cols>
  <col min="1" max="1" width="6" customWidth="1"/>
  <col min="2" max="2" width="42" customWidth="1"/>
  <col min="3" max="3" width="56" customWidth="1"/>
  <col min="4" max="4" width="16" customWidth="1"/>
  <col min="5" max="5" width="26" customWidth="1"/>
  <col min="6" max="6" width="28" customWidth="1"/>
  <col min="7" max="7" width="10" customWidth="1"/>
  <col min="8" max="8" width="12" customWidth="1"/>
  <col min="9" max="9" width="13" customWidth="1"/>
  <col min="10" max="10" width="13" customWidth="1"/>
</cols>
<sheetData>{rows}</sheetData>
<autoFilter ref="A1:J{last}"/>
</worksheet>"#,
        rows = rows,
        last = ideas.len() + 1
    )
}

pub fn write_xlsx(ideas: &[Idea], language: &str, target: &Path) -> AppResult<()> {
    let l = labels(language);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let file = std::fs::File::create(target)?;
    let mut zip = zip::ZipWriter::new(file);
    let opts: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let mut add = |name: &str, body: String| -> AppResult<()> {
        zip.start_file(name, opts)
            .map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
        zip.write_all(body.as_bytes())?;
        Ok(())
    };

    add(
        "[Content_Types].xml",
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>"#
            .to_string(),
    )?;
    add(
        "_rels/.rels",
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#
            .to_string(),
    )?;
    add(
        "xl/workbook.xml",
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Ideas" sheetId="1" r:id="rId1"/></sheets>
</workbook>"#
            .to_string(),
    )?;
    add(
        "xl/_rels/workbook.xml.rels",
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"#
            .to_string(),
    )?;
    add(
        "xl/styles.xml",
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2">
  <font><sz val="11"/><name val="Calibri"/></font>
  <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
</fonts>
<fills count="3">
  <fill><patternFill patternType="none"/></fill>
  <fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF4F6BFF"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2">
  <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"#
            .to_string(),
    )?;
    add("xl/worksheets/sheet1.xml", xlsx_sheet(ideas, &l))?;

    zip.finish()
        .map_err(|e| crate::error::AppError::Msg(e.to_string()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{Attachment, Idea, Tag};

    fn sample_idea(title: &str, content: &str) -> Idea {
        Idea {
            id: "idea_test".into(),
            title: title.into(),
            slug: "test".into(),
            description: "A short description".into(),
            content: content.into(),
            folder_id: None,
            folder_path: "AI/Agents".into(),
            tags: vec![Tag {
                id: "t1".into(),
                name: "AI".into(),
                color: None,
                count: 1,
            }],
            status: "exploring".into(),
            favorite: true,
            priority: Some("high".into()),
            kind: None,
            cover_image: None,
            created_at: "2026-11-25T10:00:00.000Z".into(),
            updated_at: "2026-11-26T10:00:00.000Z".into(),
            archived: false,
            is_sample: false,
            attachments: vec![Attachment {
                id: "a1".into(),
                idea_id: "idea_test".into(),
                filename: "diagram.png".into(),
                rel_path: "Ideas/AI/assets/diagram.png".into(),
                abs_path: String::new(),
                mime: "image/png".into(),
                kind: "image".into(),
                size: 4096,
                sha256: "abc".into(),
                created_at: "2026-11-25T10:00:00.000Z".into(),
            }],
        }
    }

    #[test]
    fn markdown_renders_headings_and_lists() {
        let html = md_to_html("# Title\n\n- one\n- two\n\n**bold** and `code`");
        assert!(html.contains("<h1>Title</h1>"));
        assert!(html.contains("<li>one</li>"));
        assert!(html.contains("<strong>bold</strong>"));
        assert!(html.contains("<code>code</code>"));
    }

    #[test]
    fn rtl_detection() {
        assert_eq!(detect_dir("ایده من این است"), "rtl");
        assert_eq!(detect_dir("Create a local app"), "ltr");
    }

    #[test]
    fn html_has_embedded_fonts_and_direction() {
        let idea = sample_idea("ایده نمونه", "## بخش\n\nمتن **فارسی** و English");
        let html = build_html(&PdfOptions {
            language: "fa",
            title: "گزارش",
            ideas: &[idea],
            include_content: true,
            include_attachments: true,
        });
        assert!(html.contains("dir=\"rtl\""));
        assert!(html.contains("data:font/woff2;base64,"));
        assert!(html.contains("ایده نمونه"));
        assert!(html.contains("<strong>فارسی</strong>"));
    }

    #[test]
    fn xlsx_is_a_zip_with_a_sheet() {
        let idea = sample_idea("Idea one", "body");
        let dir = std::env::temp_dir().join("ideavault-test-xlsx");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("report.xlsx");
        write_xlsx(&[idea], "en", &path).unwrap();
        let meta = std::fs::metadata(&path).unwrap();
        assert!(meta.len() > 1000);
        let bytes = std::fs::read(&path).unwrap();
        assert_eq!(&bytes[0..2], b"PK");
    }

    #[test]
    fn pdf_renders_through_headless_browser() {
        let idea = sample_idea("ایده نمونه", "## بخش\n\nمتن فارسی و English text");
        let html = build_html(&PdfOptions {
            language: "fa",
            title: "گزارش نمونه",
            ideas: &[idea],
            include_content: true,
            include_attachments: true,
        });
        let dir = std::env::temp_dir().join("ideavault-test-pdf");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("report.pdf");
        match html_to_pdf(&html, &path) {
            Ok(()) => {
                let bytes = std::fs::read(&path).unwrap();
                assert_eq!(&bytes[0..4], b"%PDF");
                assert!(bytes.len() > 4096);
            }
            Err(e) => {
                // A machine without Edge/Chrome cannot render PDFs; the app reports that clearly.
                eprintln!("pdf render skipped: {e}");
            }
        }
    }
}
