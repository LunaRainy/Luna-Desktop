#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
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
fn hotkey(app: tauri::AppHandle) -> bool {
    app.global_shortcut().is_registered("Alt+Space")
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            launch,
            reveal,
            export_note,
            hotkey
        ])
        .setup(|app| {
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
            let _ = app.global_shortcut().on_shortcut("Alt+Space", |app, _, e| {
                if e.state == ShortcutState::Pressed {
                    show(app);
                    let _ = app.emit("search", ());
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Luna Desktop 启动失败");
}
