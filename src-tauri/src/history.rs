use std::{
    ptr::null_mut,
    sync::{
        atomic::{AtomicBool, Ordering},
        OnceLock,
    },
    time::Duration,
};
use tauri::{AppHandle, Emitter, WebviewWindow};
use windows_sys::Win32::{
    Foundation::*,
    System::{DataExchange::*, Memory::*},
    UI::{Shell::*, WindowsAndMessaging::*},
};

static APP: OnceLock<AppHandle> = OnceLock::new();
static ENABLED: AtomicBool = AtomicBool::new(false);
static READY: AtomicBool = AtomicBool::new(false);

// Subclass runs on the main HWND owner thread. Never wait for the clipboard here.
unsafe extern "system" fn event(
    hwnd: HWND,
    msg: u32,
    w: WPARAM,
    l: LPARAM,
    id: usize,
    _: usize,
) -> LRESULT {
    if msg == WM_CLIPBOARDUPDATE && ENABLED.load(Ordering::Acquire) {
        if let Some(app) = APP.get() {
            let _ = app.emit_to("main", "clipboard-change", GetClipboardSequenceNumber());
        }
    }
    if msg == WM_NCDESTROY {
        RemoveClipboardFormatListener(hwnd);
        RemoveWindowSubclass(hwnd, Some(event), id);
    }
    DefSubclassProc(hwnd, msg, w, l)
}
pub fn init(app: &AppHandle, window: &WebviewWindow) {
    let _ = APP.set(app.clone());
    if let Ok(handle) = window.hwnd() {
        unsafe {
            READY.store(
                SetWindowSubclass(handle.0, Some(event), 101, 0) != 0
                    && AddClipboardFormatListener(handle.0) != 0,
                Ordering::Release,
            );
        }
    }
}
#[tauri::command]
pub fn monitor_clipboard(enabled: bool) -> Result<(), ()> {
    if enabled && !READY.load(Ordering::Acquire) {
        return Err(());
    }
    ENABLED.store(enabled, Ordering::Release);
    Ok(())
}
struct Open;
impl Drop for Open {
    fn drop(&mut self) {
        unsafe {
            CloseClipboard();
        }
    }
}

#[tauri::command]
pub async fn clipboard_text(sequence: Option<u32>) -> Result<Option<String>, ()> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        for _ in 0..8 {
            if OpenClipboard(null_mut()) == 0 {
                std::thread::sleep(Duration::from_millis(12));
                continue;
            }
            let _guard = Open;
            if let Some(n) = sequence {
                if !ENABLED.load(Ordering::Acquire) || n != GetClipboardSequenceNumber() {
                    return Ok(None);
                }
            }
            for name in [
                c"ExcludeClipboardContentFromMonitorProcessing",
                c"Clipboard Viewer Ignore",
            ] {
                let format = RegisterClipboardFormatA(name.as_ptr().cast());
                if format != 0 && IsClipboardFormatAvailable(format) != 0 {
                    return Ok(None);
                }
            }
            // Unlike the exclusion marker, CanIncludeInClipboardHistory is a DWORD flag.
            let flag = RegisterClipboardFormatA(c"CanIncludeInClipboardHistory".as_ptr().cast());
            if flag != 0 && IsClipboardFormatAvailable(flag) != 0 {
                let h = GetClipboardData(flag);
                if h.is_null() || GlobalSize(h) < 4 {
                    return Ok(None);
                }
                let p = GlobalLock(h) as *const u32;
                if p.is_null() {
                    return Ok(None);
                }
                let permitted = p.read_unaligned() == 1;
                GlobalUnlock(h);
                if !permitted {
                    return Ok(None);
                }
            }
            const CF_UNICODETEXT: u32 = 13;
            if IsClipboardFormatAvailable(CF_UNICODETEXT) == 0 {
                return Ok(None);
            }
            let h = GetClipboardData(CF_UNICODETEXT);
            if h.is_null() {
                return Ok(None);
            }
            let size = GlobalSize(h) / 2;
            if size == 0 || size > 65537 {
                return Ok(None);
            }
            let data = GlobalLock(h) as *const u16;
            if data.is_null() {
                return Ok(None);
            }
            // CF_UNICODETEXT belongs to Windows and is valid only while locked.
            let wide = std::slice::from_raw_parts(data, size);
            let s = String::from_utf16_lossy(
                &wide[..wide.iter().position(|&b| b == 0).unwrap_or(size)],
            );
            GlobalUnlock(h);
            return Ok((!s.trim().is_empty()).then_some(s));
        }
        Err(())
    })
    .await
    .map_err(|_| ())?
}
