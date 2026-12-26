import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  Scan,
  ImagePlus,
  Copy,
  NotebookPen,
  Crop,
  RotateCcw,
} from "lucide-react";

type Point = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };
export function Ocr({
  note,
  copy,
}: {
  note: (s: string) => void;
  copy: (s: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null),
    origin = useRef<Point | null>(null);
  const [region, select] = useState<Box>(),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [message, status] = useState(""),
    [text, result] = useState(""),
    [lang, language] = useState("zh-CN");
  async function load(image?: File) {
    if (busy) return;
    setBusy(true);
    status("");
    try {
      const c = canvas.current!,
        ctx = c.getContext("2d", { willReadFrequently: true })!;
      if (image) {
        if (
          !["image/png", "image/jpeg", "image/webp", "image/bmp"].includes(
            image.type,
          ) ||
          image.size > 32000000
        )
          throw "请选择小于 32 MB 的 PNG、JPEG、BMP 或 WebP 图片";
        const bitmap = await createImageBitmap(image);
        if (bitmap.width * bitmap.height > 34000000) {
          bitmap.close();
          throw "图片过大，请先裁剪";
        }
        c.width = bitmap.width;
        c.height = bitmap.height;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
      } else {
        const raw = await invoke<ArrayBuffer>("capture");
        const size = new DataView(raw);
        c.width = size.getUint32(0, true);
        c.height = size.getUint32(4, true);
        ctx.putImageData(
          new ImageData(new Uint8ClampedArray(raw, 8), c.width, c.height),
          0,
          0,
        );
      }
      select(undefined);
      setReady(true);
      result("");
    } catch (err) {
      status(typeof err === "string" ? err : "无法加载图片");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const img = e.clipboardData?.files[0];
      if (img) {
        e.preventDefault();
        void load(img);
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [busy]);
  async function recognize() {
    setBusy(true);
    status("");
    try {
      const c = canvas.current!,
        rect = region ?? { x: 0, y: 0, w: 1, h: 1 };
      const w = rect.w * c.width,
        h = rect.h * c.height,
        scale = Math.min(4096 / Math.max(w, h), 1);
      const temp = document.createElement("canvas");
      temp.width = Math.max(1, Math.round(w * scale));
      temp.height = Math.max(1, Math.round(h * scale));
      const ctx = temp.getContext("2d")!;
      ctx.drawImage(
        c,
        rect.x * c.width,
        rect.y * c.height,
        w,
        h,
        0,
        0,
        temp.width,
        temp.height,
      );
      const pixels = ctx.getImageData(0, 0, temp.width, temp.height).data;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        pixels[i] = pixels[i + 2];
        pixels[i + 2] = r;
      }
      const s = await invoke<string>("ocr", new Uint8Array(pixels.buffer), {
        headers: {
          width: String(temp.width),
          height: String(temp.height),
          language: lang,
        },
      });
      result(
        lang === "zh-CN"
          ? s.replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu, "$1")
          : s,
      );
      if (!s.trim()) status("未识别到文字，可更换语言或调整选区");
    } catch (err) {
      status(typeof err === "string" ? err : "识别失败");
    } finally {
      setBusy(false);
    }
  }
  function point(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  }
  return (
    <>
      <div className="bar">
        <button disabled={busy || !isTauri()} onClick={() => load()}>
          <Scan />
          截取屏幕
        </button>
        <input
          type="file"
          ref={file}
          hidden
          accept="image/png,image/jpeg,image/webp,image/bmp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) load(f);
            e.target.value = "";
          }}
        />
        <button disabled={busy} onClick={() => file.current?.click()}>
          <ImagePlus />
          选择图片
        </button>
        <select
          aria-label="识别语言"
          value={lang}
          onChange={(e) => language(e.target.value)}
        >
          <option value="zh-CN">简体中文</option>
          <option value="en-US">英语</option>
        </select>
        <button
          className="primary"
          disabled={busy || !ready}
          onClick={recognize}
        >
          {busy ? "处理中…" : "开始识别"}
        </button>
      </div>
      <div className="ocr-grid">
        <div className="block">
          <h2>
            <Crop />
            识别区域
            <button onClick={() => select(undefined)}>
              <RotateCcw />
              整图
            </button>
          </h2>
          <p>
            {ready
              ? "拖动框选文字，或直接识别整张图片。"
              : "截取当前显示器，或按 Ctrl + V 粘贴图片。"}
          </p>
          <div className="source" hidden={!ready}>
            <canvas
              ref={canvas}
              onPointerDown={(e) => {
                if (busy) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                origin.current = point(e);
                select(undefined);
              }}
              onPointerMove={(e) => {
                const a = origin.current;
                if (!a) return;
                const b = point(e);
                const w = Math.abs(a.x - b.x),
                  h = Math.abs(a.y - b.y);
                if (w > 0.003 && h > 0.003)
                  select({
                    x: Math.min(a.x, b.x),
                    y: Math.min(a.y, b.y),
                    w,
                    h,
                  });
              }}
              onLostPointerCapture={() => (origin.current = null)}
            />
            {region && (
              <div
                style={{
                  left: region.x * 100 + "%",
                  top: region.y * 100 + "%",
                  width: region.w * 100 + "%",
                  height: region.h * 100 + "%",
                }}
              />
            )}
          </div>
          {!ready && (
            <button className="drop" onClick={() => file.current?.click()}>
              <Scan />
              选择本地图片
            </button>
          )}
        </div>
        <div className="block">
          <h2>
            识别结果
            <button disabled={!text} onClick={() => copy(text)}>
              <Copy />
              复制
            </button>
            <button disabled={!text} onClick={() => note(text)}>
              <NotebookPen />
              存为笔记
            </button>
          </h2>
          <textarea
            value={text}
            placeholder="识别在本机完成，可在这里校对文字。"
            onChange={(e) => result(e.target.value)}
          />
        </div>
      </div>
      <p role="status">{message}</p>
    </>
  );
}
