mod attachments;
mod backup;
mod commands;
mod db;
mod error;
mod export;
mod git;
mod github;
mod markdown;
mod models;
mod repo;
mod samples;
mod tasks;
mod vault;

use commands::AppState;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

pub fn show_capture(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        let _ = w.center();
    } else {
        let _ = build_capture_window(app);
    }
}

fn build_capture_window(app: &AppHandle) -> tauri::Result<tauri::WebviewWindow> {
    WebviewWindowBuilder::new(app, "capture", WebviewUrl::App("index.html#/capture".into()))
        .title("Quick Capture — IdeaVault")
        .inner_size(620.0, 400.0)
        .min_inner_size(520.0, 340.0)
        .resizable(true)
        .decorations(false)
        .transparent(false)
        .always_on_top(true)
        .center()
        .skip_taskbar(true)
        .visible(false)
        .shadow(true)
        .build()
}

fn toggle_capture(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        match w.is_visible() {
            Ok(true) => {
                let _ = w.hide();
            }
            _ => {
                let _ = w.show();
                let _ = w.set_focus();
                let _ = w.center();
            }
        }
    } else {
        let _ = build_capture_window(app);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
/// Write a crash report next to the app's data so a failure is never silent.
fn install_panic_logger() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let dir = crate::vault::config_dir();
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("crash.log");
        let when = chrono::Local::now().format("%Y-%m-%d %H:%M:%S");
        let location = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown".into());
        let message = if let Some(s) = info.payload().downcast_ref::<&str>() {
            (*s).to_string()
        } else if let Some(s) = info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "panic".into()
        };
        let backtrace = std::backtrace::Backtrace::force_capture();
        let entry = format!("[{when}] {message}
  at {location}
{backtrace}

");
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
            let _ = f.write_all(entry.as_bytes());
        }
        default_hook(info);
    }));
}

pub fn run() {
    install_panic_logger();
    let vault_path = commands::initial_vault_path();
    let state = match AppState::open(vault_path.clone()) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("Failed to open vault at {:?}: {e}", vault_path);
            let fallback = vault::config_dir().join("Vault");
            AppState::open(fallback).expect("Could not create a vault")
        }
    };

    tauri::Builder::default()
        // Must be the first plugin: a second launch focuses the running window instead of
        // opening the same vault and WebView2 profile twice.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let is_capture = shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space);
                        if is_capture {
                            toggle_capture(app);
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let handle = app.handle().clone();
            app.manage(state);

            let vault_root = {
                let st = app.state::<AppState>();
                let v = match st.vault.lock() {
                    Ok(g) => g.root.clone(),
                    Err(_) => std::path::PathBuf::new(),
                };
                v
            };
            if !vault_root.as_os_str().is_empty() {
                let _ = app.asset_protocol_scope().allow_directory(&vault_root, true);
            }

            let _ = build_capture_window(&handle);

            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            if let Err(e) = app.global_shortcut().register(shortcut) {
                eprintln!("Global shortcut unavailable: {e}");
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
                WindowEvent::CloseRequested { api, .. } if window.label() == "capture" => {
                    api.prevent_close();
                    let _ = window.hide();
                }
                WindowEvent::CloseRequested { .. } if window.label() == "main" => {
                    // Closing the main window hides it; the app lives on in the tray/shortcut.
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::counts,
            commands::list_folders,
            commands::list_tags,
            commands::list_ideas,
            commands::get_idea,
            commands::create_idea,
            commands::update_idea,
            commands::delete_idea,
            commands::restore_idea,
            commands::purge_idea,
            commands::duplicate_idea,
            commands::move_ideas,
            commands::create_folder,
            commands::update_folder,
            commands::delete_folder,
            commands::rename_tag,
            commands::delete_tag,
            commands::set_tag_color,
            commands::search,
            commands::dashboard,
            commands::settings_get,
            commands::settings_set,
            commands::vault_pick_directory,
            commands::vault_switch,
            commands::vault_info,
            commands::open_path,
            commands::reveal_path,
            commands::open_url,
            commands::copy_text,
            commands::show_main_window,
            commands::attachment_pick_and_add,
            commands::attachment_add_paths,
            commands::attachment_remove,
            commands::attachment_rename,
            commands::import_markdown,
            commands::export_markdown,
            commands::rebuild_index,
            commands::backup_create,
            commands::backup_list,
            commands::backup_restore,
            commands::backup_choose_file,
            commands::vault_export_zip,
            commands::git_status,
            commands::git_init,
            commands::git_commit,
            commands::git_push,
            commands::git_pull,
            commands::git_sync,
            commands::git_history,
            commands::git_set_remote,
            commands::github_sign_in,
            commands::github_account_cached,
            commands::github_repos,
            commands::github_create_repo,
            commands::github_connect_repo,
            commands::github_disconnect,
            commands::github_pick_token_help,
            commands::github_open_repo,
            commands::seed_samples,
            commands::clear_samples,
            commands::hide_capture_window,
            commands::open_capture_window,
            commands::task_board,
            commands::task_counts,
            commands::task_get,
            commands::task_create,
            commands::task_update,
            commands::task_delete,
            commands::task_move,
            commands::task_seed_demo,
            commands::task_archive,
            commands::report_export,
        ])
        .run(tauri::generate_context!())
        .expect("error while running IdeaVault");
}
