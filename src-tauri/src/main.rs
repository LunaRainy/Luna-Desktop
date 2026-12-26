#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod history;
mod ocr;
mod programs;
use std::{path::PathBuf, process::Command};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

fn show(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
#[tauri::command]
fn launch(id: String) -> Result<(), ()> {
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or(())?);
    let exe = match id.as_str() {
        "calc" => root.join("System32/calc.exe"),
        "editor" => root.join("System32/notepad.exe"),
        "explorer" => root.join("explorer.exe"),
        "snip" => root.join("System32/SnippingTool.exe"),
        _ => return Err(()),
    };
    Command::new(exe).spawn().map(|_| ()).map_err(|_| ())
}
#[tauri::command]
fn reveal(path: PathBuf) -> Result<(), ()> {
    if !matches!(path.components().next(),Some(std::path::Component::Prefix(p)) if matches!(p.kind(),std::path::Prefix::Disk(_)))
        || !path.is_absolute()
        || !path.is_file()
    {
        return Err(());
    }
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or(())?);
    Command::new(root.join("explorer.exe"))
        .arg("/select,")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|_| ())
}
#[tauri::command]
async fn export_note(app: tauri::AppHandle, text: String) -> Result<bool, ()> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("Markdown", &["md"])
            .set_file_name("Luna.md")
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let p = file.into_path().map_err(|_| ())?;
        if p.extension().and_then(|e| e.to_str()) != Some("md") {
            return Err(());
        }
        std::fs::write(p, text).map(|_| true).map_err(|_| ())
    })
    .await
    .map_err(|_| ())?
}
#[tauri::command]
fn hotkey(app: tauri::AppHandle) -> &'static str {
    ["Alt+Space", "Alt+Shift+Space"]
        .into_iter()
        .find(|key| app.global_shortcut().is_registered(*key))
        .unwrap_or("")
}

#[tauri::command]
fn open_search(app: tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("palette") {
        let _ = w.center();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = w.emit_to("palette", "search", ());
    }
}
#[tauri::command]
fn dispatch(app: tauri::AppHandle, target: String) {
    if let Some(w) = app.get_webview_window("palette") {
        let _ = w.hide();
    }
    if !target.starts_with("external:") && !target.starts_with("program:") {
        show(&app)
    }
    let _ = app.emit_to("main", "dispatch", target);
}
#[tauri::command]
fn folder(app: tauri::AppHandle, id: String) -> Result<(), ()> {
    let p = app.path();
    let path = match id.as_str() {
        "桌面" => p.desktop_dir(),
        "下载" => p.download_dir(),
        "文档" => p.document_dir(),
        "图片" => p.picture_dir(),
        _ => return Err(()),
    }
    .map_err(|_| ())?;
    if !path.is_dir() {
        return Err(());
    }
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or(())?);
    Command::new(root.join("explorer.exe"))
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|_| ())
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            programs::start_menu,
            programs::start_program,
            launch,
            reveal,
            export_note,
            open_search,
            dispatch,
            folder,
            history::clipboard_text,
            history::monitor_clipboard,
            ocr::ocr,
            ocr::capture,
            hotkey
        ])
        .setup(|app| {
            history::init(app.handle(), &app.get_webview_window("main").unwrap());
            let palette = app.get_webview_window("palette").unwrap();
            let popup = palette.clone();
            palette.on_window_event(move |event| match event {
                tauri::WindowEvent::Focused(false) => {
                    let _ = popup.hide();
                }
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = popup.hide();
                }
                _ => {}
            });
            let open = MenuItem::with_id(app, "open", "打开工作台", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出 Luna", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Luna Desktop")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => (),
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = e
                    {
                        show(tray.app_handle())
                    }
                })
                .build(app)?;
            for shortcut in ["Alt+Space", "Alt+Shift+Space"] {
                if app
                    .global_shortcut()
                    .on_shortcut(shortcut, |app, _, e| {
                        if e.state == ShortcutState::Pressed {
                            open_search(app.clone());
                        }
                    })
                    .is_ok()
                {
                    break;
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Luna Desktop 启动失败");
}
