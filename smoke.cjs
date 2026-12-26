const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const server = await import("vite").then((m) =>
    m.preview({ preview: { host: "127.0.0.1", port: 4187, strictPort: true } }),
  );
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 776 } });
    p.setDefaultTimeout(4000);
    p.on("pageerror", (x) => console.error(x));
    await p.goto("http://127.0.0.1:4187");
    await p.locator("h1").first().waitFor();
    if (process.env.SCREEN) await p.screenshot({ path: process.env.SCREEN });

    for (let width of [820, 925, 930, 1091, 1200, 1600]) {
      await p.setViewportSize({ width, height: 700 });
      assert.deepEqual(
        await p.evaluate(() =>
          Array.from(document.querySelectorAll("section,aside,button"))
            .filter((b) => b.scrollWidth > b.clientWidth + 1)
            .map((b) => b.textContent.slice(0, 12)),
        ),
        [],
        String(width),
      );
    }
    await p.keyboard.press("Alt+n");
    await p.locator("textarea").fill("# Hello");
    await p.getByPlaceholder("笔记标题").fill("测试笔记");
    await p.getByText("预览", { exact: true }).click();
    await p.locator("article h1").waitFor();
    await p.reload();
    await p.locator(".recent").getByText("测试笔记").waitFor();
    await p.getByTitle("固定到工作台").first().click();
    await p.keyboard.press("Control+k");
    await p.locator(".search input:focus").waitFor();
    await p.keyboard.type("Hello");
    await p.keyboard.press("Enter");
    await p.locator("article h1").waitFor();
    await p.keyboard.press("Escape");
    await p.getByTitle("取消固定").waitFor();
    // Exercise the event consumer without reading or replacing the user's clipboard.
    await p.addInitScript(() => {
      window.isTauri = true;
      let monitoring = false;
      window.__TAURI_INTERNALS__ = {
        metadata: {
          currentWindow: { label: location.search ? "palette" : "main" },
        },
        transformCallback: (callback) => callback,
        invoke: async (cmd, args) => {
          if (
            cmd === "plugin:event|listen" &&
            args.event === "clipboard-change"
          )
            window.testCopy = (text) => args.handler({ payload: text });
          if (cmd === "monitor_clipboard") monitoring = args.enabled;
          if (cmd === "clipboard_text")
            return monitoring ? args.sequence : null;
          if (cmd === "start_menu") return ["Luna Test"];
          if (cmd === "dispatch") window.action = args.target;
          if (cmd === "hotkey") return "Alt+Space";
        },
      };
    });
    await p.reload();
    await p.getByTitle("剪贴板").click();
    await p.getByText("开启自动记录").click();
    await p.evaluate(async () => {
      for (let i = 0; i < 51; i++) await window.testCopy("mock-" + i);
      await window.testCopy("mock-1");
    });
    const entries = p.getByTitle("复制内容");
    await entries.first().waitFor();
    assert.equal(await entries.count(), 50);
    assert.equal(await entries.first().innerText(), "mock-1");
    await p.getByText("暂停记录").click();
    await p.evaluate(() => window.testCopy("paused"));
    assert.equal(await entries.first().innerText(), "mock-1");
    await p.getByText("清空历史").click();
    assert.equal(await entries.count(), 0);
    await p.goto("http://127.0.0.1:4187/?palette");
    await p.locator("input").fill("apps: Luna Test");
    await p.getByText("Luna Test").waitFor();
    await p.locator("input").fill("notes: Hello");
    await p.getByText("测试笔记").waitFor();
    await p.locator("input").fill("cmd: 新建笔记");
    await p.keyboard.press("Enter");
    assert.equal(await p.evaluate(() => window.action), "page:9");
    console.log("PASS");
  } finally {
    await browser.close();
    server.httpServer.close();
  }
})();
