import { useState, useEffect, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Search, X, Copy } from "lucide-react";

export function useHistory(notify: (s: string) => void) {
  const [clips, update] = useState<string[]>([]),
    [enabled, setEnabled] = useState(false),
    [query, filter] = useState("");
  const generation = useRef(0);
  function add(value: string) {
    update((prev) => [value, ...prev.filter((x) => x !== value)].slice(0, 50));
  }
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    const sub = listen<number>("clipboard-change", async ({ payload }) => {
      const tag = generation.current;
      try {
        const s = await invoke<string | null>("clipboard_text", {
          sequence: payload,
        });
        if (alive && s && generation.current === tag) add(s);
      } catch {
        /* A different app may still hold the clipboard. */
      }
    });
    sub.then(() => {
      if (alive && localStorage.getItem("monitor") === "yes") toggle(true);
    });
    return () => {
      alive = false;
      sub.then((f) => f());
    };
  }, []);
  async function toggle(next: boolean) {
    try {
      generation.current++;
      await invoke("monitor_clipboard", { enabled: next });
      setEnabled(next);
      localStorage.setItem("monitor", next ? "yes" : "no");
    } catch {
      notify("无法启动剪贴板监听，请使用 Windows 桌面版");
    }
  }
  async function read() {
    try {
      const s = isTauri()
        ? await invoke<string | null>("clipboard_text", { sequence: null })
        : await navigator.clipboard.readText();
      if (s) add(s);
      else notify("没有可收集的文本或内容已受保护");
    } catch {
      notify("剪贴板正忙，请重试");
    }
  }
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s);
      notify("已复制");
    } catch {
      notify("复制失败");
    }
  }
  const view = (
    <>
      <div className="bar">
        <button className="primary" onClick={() => toggle(!enabled)}>
          {enabled ? "暂停记录" : "开启自动记录"}
        </button>
        <button onClick={read}>读取一次</button>
        <button
          onClick={() => {
            generation.current++;
            update([]);
            filter("");
          }}
        >
          清空历史
        </button>
      </div>
      <p>
        {enabled ? "正在记录" : "自动记录已关闭"} · 最近 50
        条文本仅保留在内存中，退出清空。复制密码或私密信息前请暂停。
      </p>
      <div className="search">
        <Search />
        <input
          value={query}
          onChange={(e) => filter(e.target.value)}
          placeholder="搜索剪贴板历史"
        />
      </div>
      {clips
        .filter((c) => c.toLowerCase().includes(query.toLowerCase()))
        .map((c) => (
          <div className="row" key={c}>
            <button className="entry" title="复制内容" onClick={() => copy(c)}>
              <Copy />
              <span>{c}</span>
            </button>
            <button
              title="移除"
              onClick={() => update((a) => a.filter((x) => x !== c))}
            >
              <X />
            </button>
          </div>
        ))}
    </>
  );
  return { view, copy, enabled };
}
