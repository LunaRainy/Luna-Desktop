import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import {
  House,
  Clipboard,
  Languages,
  Scan,
  Search,
  Layers,
  LayoutGrid,
  Terminal,
  Pencil,
  Settings,
  Minus,
  Square,
  X,
  FileText,
  Pin,
  PinOff,
  Plus,
  Folder,
  Calculator,
  NotebookPen,
  ChevronRight,
  ArrowLeft,
  PanelLeft,
  Monitor,
  Clock3,
  Download,
  Image,
  Files,
  ChevronDown,
  HardDrive,
  PanelRight,
  Scissors,
} from "lucide-react";
import "./style.css";
import "./workbench.css";
import { useHistory } from "./Clipboard";
import { Ocr } from "./Ocr";

const desktop = isTauri();
const nav = [
  ["工作台", House],
  ["剪贴板", Clipboard],
  ["词典", Languages],
  ["截图识别", Scan],
  ["文件搜索", Search],
  ["知识库", Layers],
  ["应用启动器", LayoutGrid],
  ["快捷命令", Terminal],
  ["设置", Settings],
] as const;
const tools = [
  ["截图识别", Scan, "A", 3],
  ["离线词典", Languages, "Q", 2],
  ["剪贴板", Clipboard, "V", 1],
  ["新建笔记", Pencil, "N", 9],
] as const;
type Item = {
  id: string;
  name: string;
  type: "笔记" | "文件" | "应用";
  body?: string;
  path?: string;
  time?: number;
  pin?: boolean;
};
const apps: Item[] = [
  { id: "explorer", name: "文件资源管理器", type: "应用" },
  { id: "calc", name: "计算器", type: "应用" },
  { id: "editor", name: "记事本", type: "应用" },
  { id: "snip", name: "截图工具", type: "应用" },
];
const icons: Record<string, typeof House> = {
  explorer: Folder,
  calc: Calculator,
  editor: NotebookPen,
  snip: Scissors,
};
const dictionary: Record<string, string> = {
  clipboard: "剪贴板",
  workspace: "工作区",
  shortcut: "快捷键",
  launcher: "启动器",
  screenshot: "屏幕截图",
  file: "文件",
  folder: "文件夹",
  search: "搜索",
  desktop: "桌面",
  markdown: "轻量级标记语言",
  plugin: "插件",
  command: "命令",
  terminal: "终端",
  thread: "线程",
  process: "进程",
  kernel: "内核",
  memory: "内存",
  pointer: "指针",
  stack: "栈",
  heap: "堆",
  interrupt: "中断",
  register: "寄存器",
  buffer: "缓冲区",
  cache: "缓存",
  firmware: "固件",
  driver: "驱动程序",
  compile: "编译",
  debug: "调试",
  build: "构建",
  release: "发布",
};
const key = "luna.items.v1";
function initial(): Item[] {
  const saved = localStorage.getItem(key);
  return saved
    ? JSON.parse(saved)
    : [
        {
          id: "help",
          type: "笔记",
          name: "欢迎使用 Luna Desktop",
          body: "# 欢迎使用 Luna Desktop\n\n按 Ctrl + K 查找工具、笔记和应用。点击右侧图钉，将常用项留在首页。\n\n- 在知识库创建 Markdown 笔记，可导出为 .md 文件。\n- 在文件搜索中添加常用文件，点击即可定位。\n- 关闭窗口后，可从系统托盘重新打开或退出。",
          time: Date.now(),
        },
        ...apps,
      ];
}
function age(t: number, now: number) {
  const m = Math.floor((now - t) / 60000);
  return m < 1
    ? "刚刚"
    : m < 60
      ? m + " 分钟前"
      : m < 1440
        ? Math.floor(m / 60) + " 小时前"
        : Math.floor(m / 1440) + " 天前";
}
const folders = [
  ["桌面", Monitor],
  ["文档", FileText],
  ["下载", Download],
  ["图片", Image],
] as const;
const popup = desktop && getCurrentWindow().label === "palette";
const send = (target: string) => invoke("dispatch", { target });
function Palette() {
  const [items, load] = useState(initial),
    [q, search] = useState(""),
    [i, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const [programs, setPrograms] = useState<string[]>([]);
  useEffect(() => {
    invoke<string[]>("start_menu")
      .then(setPrograms)
      .catch(() => setPrograms([]));
  }, []);

  const trimmed = q.trim().toLowerCase();
  const scope = trimmed.match(/^(apps|files|notes|cmd):/)?.[1];
  const term = scope ? trimmed.slice(scope.length + 1).trim() : trimmed;
  const categories: Record<string, string> = {
    apps: "应用",
    files: "文件",
    notes: "笔记",
    cmd: "命令",
  };
  const results = [
    ...items.map((item) => ({
      label: item.name,
      id: (item.type === "笔记" ? "note:" : "external:") + item.id,
      detail: item.type,
      Icon: icons[item.id] || FileText,
      body: item.body,
    })),
    ...(term || scope === "apps"
      ? programs.map((label, index) => ({
          label,
          Icon: LayoutGrid,
          id: "program:" + index,
          detail: "应用",
          body: "",
        }))
      : []),
    ...[...nav, ["新建笔记", Pencil] as const].map(([label, Icon], p) => ({
      label,
      Icon,
      id: "page:" + p,
      detail: "命令",
      body: "",
    })),
  ]
    .filter(
      (x) =>
        (!scope || x.detail === categories[scope]) &&
        (x.label + " " + (x.body || "")).toLowerCase().includes(term),
    )
    .sort(
      (a, b) =>
        Number(b.label.toLowerCase().startsWith(term)) -
        Number(a.label.toLowerCase().startsWith(term)),
    );
  useEffect(() => {
    function reset() {
      load(initial());
      search("");
      select(0);
      requestAnimationFrame(() => {
        input.current?.focus();
        document.querySelector(".choices")?.scrollTo(0, 0);
      });
    }
    const sub = listen("search", reset);
    window.addEventListener("focus", reset);
    return () => {
      sub.then((f) => f());
      window.removeEventListener("focus", reset);
    };
  }, []);
  useEffect(() => {
    document
      .querySelector(".choices .active")
      ?.scrollIntoView({ block: "nearest" });
  }, [i, q]);
  const hide = () => getCurrentWindow().hide();
  return (
    <div
      className="palette"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") hide();
        if (!results.length) return;
        if (e.key === "Enter" && e.target === input.current)
          if (results[i]) send(results[i].id);
        if (["ArrowUp", "ArrowDown"].includes(e.key)) {
          e.preventDefault();
          select(
            (i + results.length + (e.key === "ArrowDown" ? 1 : -1)) %
              results.length,
          );
        }
      }}
    >
      <div className="search" data-tauri-drag-region>
        <img src="/luna.svg" width="29" />
        <input
          ref={input}
          autoFocus
          placeholder="搜索应用、文件、笔记或命令"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            select(0);
          }}
        />
        <button onClick={hide}>Esc</button>
      </div>
      <div className="scopes">
        {Object.entries({ all: "全部", ...categories }).map(([k, label]) => (
          <button
            key={k}
            className={(scope || "all") === k ? "active" : ""}
            onClick={() => {
              search((k === "all" ? "" : k + ": ") + term);
              select(0);
              input.current?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="choices">
        {results.map(({ label, Icon, id, detail }, n) => (
          <button
            key={id}
            className={"row " + (n === i ? "active" : "")}
            onClick={() => send(id)}
          >
            <Icon />
            <span>{label}</span>
            <small>{detail}</small>
          </button>
        ))}
        {!results.length && <p className="empty">未找到匹配项</p>}
      </div>
      <footer>↑ ↓　选择　　 ↵　打开　　 Esc　关闭</footer>
    </div>
  );
}
function App() {
  const [items, setItems] = useState(initial),
    [page, setPage] = useState(0),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("全部"),
    [current, setCurrent] = useState<Item>(),
    [preview, setPreview] = useState(false),
    [side, setSide] = useState(localStorage.getItem("side") !== "off"),
    [picked, pick] = useState("help"),
    [showFolders, toggleFolders] = useState(true),
    [word, setWord] = useState(""),
    [msg, setMsg] = useState(""),
    [now, setNow] = useState(Date.now),
    [hot, setHot] = useState(""),
    [collapsed, collapse] = useState(false),
    [index, select] = useState(0),
    [privateMode, privacy] = useState(localStorage.getItem("private") === "1");
  const history = useHistory(setMsg);
  const selected = items.find((i) => i.id === picked) || items[0];
  const openFolder = (id: string) =>
    invoke("folder", { id }).catch(() => setMsg("文件夹不可用"));
  const dispatch = useRef((target: string) => {});
  dispatch.current = (target) => {
    const [mode, id] = target.split(":");
    if (mode === "program")
      invoke("start_program", { index: Number(id) }).catch(() =>
        setMsg("快捷方式已失效，请重启 Luna 刷新"),
      );
    else if (mode === "page") go(Number(id));
    else {
      const item = items.find((i) => i.id === id);
      if (item) run(item);
    }
  };
  const search = useRef<HTMLInputElement>(null);
  const date = new Date(now),
    hour = date.getHours();
  function save(next: Item[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setItems(next);
      return true;
    } catch {
      setMsg("本地空间不足，保存失败，请先导出笔记");
      return false;
    }
  }
  function put(i: Item) {
    return save([i, ...items.filter((x) => x.id !== i.id)]);
  }
  function go(p: number) {
    if (p !== 10) search.current?.blur();
    setQuery("");
    setPage(p);
    setFilter("全部");
    select(0);
    if (p === 9) {
      setCurrent({ id: crypto.randomUUID(), name: "", body: "", type: "笔记" });
      setPreview(false);
    } else setCurrent(undefined);
    if (p === 10) requestAnimationFrame(() => search.current?.focus());
  }
  function focusSearch() {
    if (desktop) invoke("open_search").catch(() => go(10));
    else go(10);
  }
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    if (desktop) invoke<string>("hotkey").then(setHot);
    const sub = desktop
      ? listen<string>("dispatch", (e) => dispatch.current(e.payload))
      : null;
    function keys(e: KeyboardEvent) {
      if (e.isComposing) return;
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch();
      }
      if (e.altKey) {
        const a = tools.find((t) => t[2] === e.key.toUpperCase());
        if (a) {
          e.preventDefault();
          go(a[3]);
        }
      }
      if (e.key === "Escape") go(0);
    }
    window.addEventListener("keydown", keys);
    return () => {
      clearInterval(t);
      sub?.then((f) => f());
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => setMsg(""), 3500);
      return () => clearTimeout(t);
    }
  }, [msg]);
  async function run(i: Item) {
    try {
      if (i.type === "笔记") {
        go(9);
        setCurrent(i);
        setPreview(true);
      } else if (!desktop) {
        setMsg("请在 Windows 桌面版使用");
        return;
      } else if (i.type === "应用") await invoke("launch", { id: i.id });
      else await invoke("reveal", { path: i.path });
      put({ ...i, time: Date.now() });
    } catch {
      setMsg("无法打开，请检查文件或应用是否存在");
    }
  }
  async function addFile() {
    if (!desktop) return setMsg("请在 Windows 桌面版添加文件");
    const paths = await open({ multiple: true });
    if (paths)
      save([
        ...paths
          .filter((p) => !items.some((i) => i.path === p))
          .map((path) => ({
            id: crypto.randomUUID(),
            name: path.split(/[\\/]/).pop()!,
            type: "文件" as const,
            path,
            time: Date.now(),
          })),
        ...items,
      ]);
  }
  const q = query.trim().toLowerCase();
  const list = items
    .filter((i) =>
      page === 0
        ? (i.pin || (!privateMode && i.time)) &&
          (filter === "全部" || filter === i.type)
        : page === 10 ||
          i.type ===
            ({ 4: "文件", 5: "笔记", 6: "应用" } as Record<number, string>)[
              page
            ],
    )
    .filter(
      (i) =>
        i.name.toLowerCase().includes(q) || i.body?.toLowerCase().includes(q),
    )
    .sort(
      (a, b) =>
        Number(!!b.pin) - Number(!!a.pin) || (b.time || 0) - (a.time || 0),
    );
  const commands = [
    ...nav.map(([name, Icon], p) => ({ name, Icon, p })),
    { name: "新建笔记", Icon: Pencil, p: 9 },
  ].filter((c) => c.name.includes(q));
  const actions = [
    ...list.map((i) => () => run(i)),
    ...commands.map((c) => () => go(c.p)),
  ];
  const box = (
    <div className="search">
      <Search size={22} />
      <input
        ref={search}
        placeholder={
          page === 4
            ? "搜索已添加的文件"
            : page === 5
              ? "搜索标题或正文"
              : "搜索应用、文件、笔记或命令"
        }
        value={query}
        onFocus={() => {
          if (!page) focusSearch();
        }}
        onChange={(e) => {
          if (page === 0) focusSearch();
          setQuery(e.target.value);
          select(0);
        }}
        onKeyDown={(e) => {
          if (page !== 10 || e.nativeEvent.isComposing) return;
          if (e.key === "Enter") actions[index]?.();
          if (["ArrowDown", "ArrowUp"].includes(e.key) && actions.length) {
            e.preventDefault();
            const n =
              (index + (e.key === "ArrowDown" ? 1 : -1) + actions.length) %
              actions.length;
            select(n);
            document
              .querySelectorAll(".result")
              [n]?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      {page === 10 ? (
        <button onClick={() => go(0)}>Esc</button>
      ) : (
        <kbd>{hot || "Ctrl K"}</kbd>
      )}
    </div>
  );
  const rows = list.map((i, n) => {
    const Icon = icons[i.id] || (i.type === "笔记" ? FileText : Monitor);
    return (
      <div
        className={"row result " + (page === 10 && index === n ? "active" : "")}
        key={i.id}
      >
        <button className="entry" onClick={() => run(i)}>
          <Icon className={"icon " + i.id.slice(0, 8)} />
          <span>{i.name}</span>
          <small>
            {i.type === "笔记"
              ? "Markdown 笔记"
              : i.type === "文件"
                ? "文件 · 定位"
                : i.type}
          </small>
          <time>{i.time ? age(i.time, now) : ""}</time>
        </button>
        <button
          className="pin"
          title={i.pin ? "取消固定" : "固定到工作台"}
          onClick={() => put({ ...i, pin: !i.pin })}
        >
          {i.pin ? <PinOff color="#bf9aff" /> : <Pin />}
        </button>
        {page === 4 && (
          <button
            title="移出列表，不删除源文件"
            onClick={() => save(items.filter((a) => a.id !== i.id))}
          >
            <X />
          </button>
        )}
      </div>
    );
  });
  function edit(change: Partial<Item>) {
    const next = { ...current!, ...change, time: Date.now() };
    if (put({ ...next, name: next.name.trim() || "未命名笔记" }))
      setCurrent(next);
  }
  return (
    <div
      className={
        "shell " + (collapsed ? "mini " : "") + (!page && side ? "split" : "")
      }
    >
      <aside>
        <div className="brand" data-tauri-drag-region>
          <img src="/luna.svg" />
          <strong>Luna Desktop</strong>
        </div>
        {nav.map(([label, Icon], p) => (
          <div className={"nav n" + p} key={p}>
            {p === 1 && (
              <>
                <button title="全局搜索" onClick={focusSearch}>
                  <Search />
                  <span>全局搜索</span>
                  <kbd>
                    {hot === "Alt+Shift+Space"
                      ? "⇧ Alt Space"
                      : hot || "Ctrl K"}
                  </kbd>
                </button>
                <h4>
                  <LayoutGrid />
                  常用工具
                </h4>
              </>
            )}
            {p === 8 && (
              <div className="folderlinks">
                <button onClick={() => toggleFolders(!showFolders)}>
                  <Folder />
                  <span>文件夹</span>
                  <ChevronDown />
                </button>
                {showFolders &&
                  folders.map(([name], n) => (
                    <button
                      className={"smallfolder col" + n}
                      key={name}
                      onClick={() => openFolder(name)}
                    >
                      <Folder fill="currentColor" />
                      <span>{name}</span>
                    </button>
                  ))}
              </div>
            )}
            <button
              key={p}
              title={label}
              className={
                (page === p ||
                (p === 5 && page === 9) ||
                (p === 0 && page === 10)
                  ? "chosen "
                  : "") + (p === 8 ? "bottom" : "")
              }
              onClick={() => go(p)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          </div>
        ))}
      </aside>
      <main>
        <header data-tauri-drag-region>
          <button title="切换侧栏" onClick={() => collapse(!collapsed)}>
            <PanelLeft />
          </button>
          {page === 0 && (
            <button
              title="切换预览栏"
              onClick={() => {
                localStorage.setItem("side", side ? "off" : "on");
                setSide(!side);
              }}
            >
              <PanelRight />
            </button>
          )}
          {desktop && (
            <>
              <button
                title="最小化"
                onClick={() => getCurrentWindow().minimize()}
              >
                <Minus />
              </button>
              <button
                title="最大化 / 还原"
                onClick={() => getCurrentWindow().toggleMaximize()}
              >
                <Square size={14} />
              </button>
              <button
                title="隐藏到托盘"
                onClick={() => getCurrentWindow().hide()}
              >
                <X />
              </button>
            </>
          )}
        </header>
        <section
          className={page === 0 ? "home" : ""}
          key={page === 10 ? 0 : page}
        >
          {page === 0 || page === 10 ? (
            <>
              <div className="hero">
                <strong>
                  {date.toLocaleTimeString("zh-CN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </strong>
                <h1>
                  {hour < 6
                    ? "夜深了"
                    : hour < 12
                      ? "早上好"
                      : hour < 18
                        ? "下午好"
                        : "晚上好"}
                  ，红叶清雨
                </h1>
                {date.toLocaleDateString("zh-CN", {
                  month: "long",
                  day: "numeric",
                })}
                {"　"}
                {date.toLocaleDateString("zh-CN", { weekday: "long" })}
              </div>
              {box}
            </>
          ) : (
            <div className="title">
              <button onClick={() => go(page === 9 ? 5 : 0)}>
                <ArrowLeft />
              </button>
              <h2>{page === 9 ? "Markdown 笔记" : nav[page][0]}</h2>
              {page === 4 ? (
                <button className="primary" onClick={addFile}>
                  <Plus />
                  添加文件
                </button>
              ) : page === 5 ? (
                <button className="primary" onClick={() => go(9)}>
                  <Plus />
                  新建笔记
                </button>
              ) : null}
            </div>
          )}
          {page === 0 && (
            <>
              <div className="block">
                <h2>
                  <Pin />
                  已固定
                </h2>
                <div className="tiles">
                  {items
                    .filter((i) => i.pin)
                    .map((i) => (
                      <button key={i.id} onClick={() => run(i)}>
                        <b>
                          <Pin />
                        </b>
                        <span>{i.name}</span>
                      </button>
                    ))}
                  {tools.map(([name, Icon, k, p]) => (
                    <button key={k} title={"Alt + " + k} onClick={() => go(p)}>
                      <b>
                        <Icon />
                      </b>
                      <span>{name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="block">
                <h2>
                  <HardDrive />
                  系统文件夹
                </h2>
                <div className="tiles">
                  {folders.map(([name, Icon], n) => (
                    <button
                      key={name}
                      className={"col" + n}
                      onClick={() => openFolder(name)}
                    >
                      <b>
                        <Icon />
                      </b>
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="block recent">
                <h2>
                  <Clock3 />
                  {privateMode ? "固定记录" : "最近使用"}
                </h2>
                <div className="tabs">
                  {["全部", "文件", "笔记", "应用"].map((f) => (
                    <button
                      key={f}
                      className={filter === f ? "on" : ""}
                      onClick={() => setFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                {rows.length ? rows : <p className="empty">暂无记录</p>}
              </div>
            </>
          )}
          {[4, 5, 6, 7].includes(page) && box}
          {page === 10 && <h2>搜索结果</h2>}
          {[4, 5, 6, 10].includes(page) && rows}
          {[7, 10].includes(page) &&
            commands.map(({ name, Icon, p }, n) => (
              <button
                key={p}
                className={
                  "row result " +
                  (page === 10 && index === n + list.length ? "active" : "")
                }
                onClick={() => go(p)}
              >
                <Icon />
                {name}
                <ChevronRight />
              </button>
            ))}
          {[4, 5, 6, 7, 10].includes(page) &&
            !(page === 7
              ? commands.length
              : page === 10
                ? actions.length
                : list.length) && (
              <p className="empty">
                <Clock3 />
                {page === 4
                  ? "添加常用文件后，即可按名称搜索和定位。"
                  : "这里暂时没有内容"}
              </p>
            )}
          {page === 9 && current && (
            <>
              <div className="bar">
                <input
                  placeholder="笔记标题"
                  value={current.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
                <button onClick={() => setPreview(!preview)}>
                  {preview ? "编辑" : "预览"}
                </button>
                {desktop && (
                  <button
                    onClick={async () => {
                      try {
                        if (await invoke("export_note", { text: current.body }))
                          setMsg("已导出 Markdown 文件");
                      } catch {
                        setMsg("导出失败，请使用 .md 扩展名");
                      }
                    }}
                  >
                    导出 .md
                  </button>
                )}
              </div>
              {preview ? (
                <article>
                  <Markdown
                    components={{
                      img: () => null,
                      a: ({ children }) => <span>{children}</span>,
                    }}
                  >
                    {current.body}
                  </Markdown>
                </article>
              ) : (
                <textarea
                  autoFocus
                  placeholder="在此输入 Markdown，自动保存在本机…"
                  value={current.body}
                  onChange={(e) => edit({ body: e.target.value })}
                />
              )}
            </>
          )}
          {page === 1 && history.view}
          {page === 2 && (
            <>
              <p>
                内置 {Object.keys(dictionary).length}{" "}
                个开发术语，支持中英文筛选。
              </p>
              <div className="search">
                <Search />
                <input
                  placeholder="例如 kernel、内核"
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                />
              </div>
              {Object.entries(dictionary)
                .filter(([a, b]) => (a + b).includes(word.toLowerCase()))
                .map(([a, b]) => (
                  <div className="row" key={a}>
                    {a}
                    <span>{b}</span>
                  </div>
                ))}
            </>
          )}
          {page === 3 && (
            <Ocr
              copy={history.copy}
              note={(body) => {
                const item: Item = {
                  id: crypto.randomUUID(),
                  name: "截图摘录 " + date.toLocaleDateString("zh-CN"),
                  type: "笔记",
                  body,
                  time: Date.now(),
                };
                if (put(item)) {
                  go(9);
                  setCurrent(item);
                }
              }}
            />
          )}
          {page === 8 && (
            <>
              <button
                className="row"
                onClick={() => {
                  localStorage.setItem("private", privateMode ? "0" : "1");
                  privacy(!privateMode);
                }}
              >
                首页仅显示已固定项目
                <span>{privateMode ? "已开启" : "已关闭"}</span>
              </button>
              <p>
                搜索快捷键　{hot ? hot + "（全局）" : "Ctrl + K（窗口内）"}
                <br />
                工具快捷键只在 Luna 窗口内生效。
                <br />
                关闭窗口将隐藏到托盘，右击托盘图标可退出。
                <br />
                Luna Desktop 0.2.0
              </p>
            </>
          )}
        </section>
      </main>
      {page === 0 && side && (
        <div className="resources">
          <div className="library">
            <h2>
              <Files />
              资源库
              <button onClick={addFile} title="添加文件">
                <Plus />
              </button>
            </h2>
            <div className="row headings">
              <span>名称</span>
              <small>类型</small>
            </div>
            <div className="files">
              {items
                .filter((i) => !privateMode || i.pin || i.type === "应用")
                .map((i) => {
                  const Icon = icons[i.id] || FileText;
                  return (
                    <button
                      key={i.id}
                      className={
                        "row " + (i.id === selected.id ? "chosen" : "")
                      }
                      onClick={() => pick(i.id)}
                      onDoubleClick={() => run(i)}
                    >
                      <Icon className={"icon " + i.id} />
                      <span>{i.name}</span>
                      <small>{i.type}</small>
                    </button>
                  );
                })}
            </div>
          </div>
          <div className="preview">
            <h2>
              <PanelRight />
              快速预览
              {(!privateMode || selected.pin || selected.type === "应用") && (
                <button onClick={() => run(selected)}>
                  {selected.type === "文件" ? "定位" : "打开"}
                  <ChevronRight />
                </button>
              )}
            </h2>
            {privateMode && !selected.pin && selected.type !== "应用" ? (
              <p>请选择资源</p>
            ) : selected.type === "笔记" ? (
              <article>
                {selected.id === "help" && <div className="cover" />}
                <Markdown
                  components={{
                    img: () => null,
                    a: ({ children }) => <span>{children}</span>,
                    h1: ({ children }) => <h3>{children}</h3>,
                  }}
                >
                  {selected.body}
                </Markdown>
              </article>
            ) : (
              <div className="detail">
                <Monitor />
                <strong>{selected.name}</strong>
                <button
                  className="primary"
                  onClick={() => put({ ...selected, pin: !selected.pin })}
                >
                  <Pin />
                  {selected.pin ? "取消固定" : "固定项目"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {msg && <output>{msg}</output>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  popup ? <Palette /> : <App />,
);
