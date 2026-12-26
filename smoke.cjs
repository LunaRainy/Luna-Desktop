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
    await p.getByText("测试笔记").waitFor();
    await p.getByTitle("固定到工作台").first().click();
    await p.keyboard.press("Control+k");
    await p.keyboard.type("Hello");
    await p.keyboard.press("Enter");
    await p.locator("article h1").waitFor();
    await p.keyboard.press("Escape");
    await p.getByTitle("取消固定").waitFor();
    console.log("PASS");
  } finally {
    await browser.close();
    server.httpServer.close();
  }
})();
