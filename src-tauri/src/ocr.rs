use tauri::{
    ipc::{InvokeBody, Request, Response},
    WebviewWindow,
};
use windows::{
    core::HSTRING,
    Globalization::Language,
    Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap},
    Media::Ocr::OcrEngine,
    Security::Cryptography::CryptographicBuffer,
};
use windows_sys::Win32::Graphics::Gdi::*;

fn recognize(bytes: &[u8], width: i32, height: i32, language: &str) -> Result<String, String> {
    if !(1..=4096).contains(&width)
        || !(1..=4096).contains(&height)
        || bytes.len() != width as usize * height as usize * 4
    {
        return Err("图片尺寸不正确".into());
    }
    let engine = Language::CreateLanguage(&HSTRING::from(language))
        .and_then(|lang| OcrEngine::TryCreateFromLanguage(&lang))
        .map_err(|_| "请在 Windows 语言设置中安装所选语言的 OCR 组件")?;
    let buffer = CryptographicBuffer::CreateFromByteArray(bytes).map_err(|_| "图片读取失败")?;
    let bitmap =
        SoftwareBitmap::CreateCopyFromBuffer(&buffer, BitmapPixelFormat::Bgra8, width, height)
            .map_err(|_| "位图转换失败")?;
    let result = engine
        .RecognizeAsync(&bitmap)
        .and_then(|task| task.join())
        .map_err(|_| "本地识别失败，请缩小选区后重试")?;
    let lines = result.Lines().map_err(|_| "无法读取识别结果")?;
    let mut text = Vec::new();
    for line in lines {
        if let Ok(s) = line.Text() {
            text.push(s.to_string())
        }
    }
    Ok(text.join("\n"))
}

#[tauri::command]
pub async fn ocr(request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("需要图片数据".into());
    };
    let size = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|s| s.to_str().ok())
            .and_then(|s| s.parse::<i32>().ok())
            .unwrap_or(0)
    };
    let (w, h) = (size("width"), size("height"));
    let lang = if request
        .headers()
        .get("language")
        .is_some_and(|x| x == "en-US")
    {
        "en-US"
    } else {
        "zh-CN"
    };
    let bytes = data.clone();
    tauri::async_runtime::spawn_blocking(move || recognize(&bytes, w, h, lang))
        .await
        .map_err(|_| "识别任务失败")?
}

// Copy a single monitor into a top-down 32-bit DIB. Header = two little endian u32s.
fn screen(x: i32, y: i32, w: i32, h: i32) -> Result<Vec<u8>, String> {
    if w <= 0 || h <= 0 || i64::from(w) * i64::from(h) > 34000000 {
        return Err("屏幕尺寸不支持".into());
    }
    let mut data = vec![0u8; 8 + 4 * w as usize * h as usize];
    data[..4].copy_from_slice(&w.to_le_bytes());
    data[4..8].copy_from_slice(&h.to_le_bytes());
    unsafe {
        let dc = GetDC(std::ptr::null_mut());
        if dc.is_null() {
            return Err("桌面不可用".into());
        }
        let mem = CreateCompatibleDC(dc);
        let bmp = CreateCompatibleBitmap(dc, w, h);
        let mut ok = false;
        if !mem.is_null() && !bmp.is_null() {
            let old = SelectObject(mem, bmp);
            let copied = BitBlt(mem, 0, 0, w, h, dc, x, y, SRCCOPY | CAPTUREBLT);
            SelectObject(mem, old);
            let mut info = BITMAPINFO::default();
            info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
            info.bmiHeader.biWidth = w;
            info.bmiHeader.biHeight = -h;
            info.bmiHeader.biPlanes = 1;
            info.bmiHeader.biBitCount = 32;
            ok = copied != 0
                && GetDIBits(
                    mem,
                    bmp,
                    0,
                    h as u32,
                    data[8..].as_mut_ptr().cast(),
                    &mut info,
                    DIB_RGB_COLORS,
                ) == h;
        }
        if !bmp.is_null() {
            DeleteObject(bmp);
        }
        if !mem.is_null() {
            DeleteDC(mem);
        }
        ReleaseDC(std::ptr::null_mut(), dc);
        if !ok {
            return Err("无法截取屏幕".into());
        }
    }
    for pixel in data[8..].chunks_exact_mut(4) {
        pixel.swap(0, 2);
        pixel[3] = 255
    }
    Ok(data)
}
#[tauri::command]
pub async fn capture(window: WebviewWindow) -> Result<Response, String> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .ok_or("未找到当前显示器")?;
    let pos = *monitor.position();
    let size = *monitor.size();
    window.hide().map_err(|_| "无法隐藏窗口")?;
    let result = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(std::time::Duration::from_millis(260));
        screen(pos.x, pos.y, size.width as i32, size.height as i32)
    })
    .await;
    let _ = window.show();
    let _ = window.set_focus();
    Ok(Response::new(result.map_err(|_| "截图失败")??))
}
