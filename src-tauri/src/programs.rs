use std::{
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
    process::Command,
    sync::OnceLock,
};

// Keep launch paths native. The palette only receives names and passes back an index.
static MENU: OnceLock<Vec<(String, PathBuf)>> = OnceLock::new();
fn collect(path: &Path, depth: u8, out: &mut Vec<(String, PathBuf)>) {
    if depth == 0 {
        return;
    }
    let Ok(entries) = path.read_dir() else { return };
    for entry in entries.flatten() {
        if out.len() >= 3000 {
            return;
        }
        let Ok(meta) = entry.metadata() else { continue };
        if meta.file_attributes() & 0x400 != 0 {
            continue;
        } // Skip reparse points.
        let p = entry.path();
        if meta.is_dir() {
            collect(&p, depth - 1, out)
        } else if p.extension().is_some_and(|s| s.eq_ignore_ascii_case("lnk")) {
            if let Some(name) = p.file_stem().and_then(|s| s.to_str()) {
                let lower = name.to_lowercase();
                if !lower.contains("uninstall") && !lower.contains("卸载") {
                    out.push((name.to_owned(), p))
                }
            }
        }
    }
}
#[tauri::command]
pub async fn start_menu() -> Result<Vec<String>, ()> {
    tauri::async_runtime::spawn_blocking(|| {
        MENU.get_or_init(|| {
            let mut entries = Vec::new();
            for key in ["APPDATA", "ProgramData"] {
                if let Some(base) = std::env::var_os(key) {
                    collect(
                        &PathBuf::from(base).join(r"Microsoft\Windows\Start Menu\Programs"),
                        6,
                        &mut entries,
                    );
                }
            }
            entries.sort_by_cached_key(|e| e.0.to_lowercase());
            entries.dedup_by(|a, b| a.0.eq_ignore_ascii_case(&b.0));
            entries
        })
        .iter()
        .map(|e| e.0.clone())
        .collect()
    })
    .await
    .map_err(|_| ())
}
#[tauri::command]
pub fn start_program(index: usize) -> Result<(), ()> {
    let (_, path) = MENU.get().and_then(|m| m.get(index)).ok_or(())?;
    if !path.is_file() {
        return Err(());
    }
    let root = PathBuf::from(std::env::var_os("SystemRoot").ok_or(())?);
    Command::new(root.join("explorer.exe"))
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|_| ())
}
