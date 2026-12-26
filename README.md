# Luna Desktop

Windows 11 个人工作台 · Tauri 2 + Rust + React + TypeScript

## 0.1.0 · 2026-12-26

- Alt + Space 唤起主窗口搜索，注册冲突时可在窗口内用 Ctrl + K。上下键选择，回车打开，Esc 返回首页。
- 在最近使用中固定常用项。设置可让首页仅显示固定项。
- Alt + N 新建 Markdown 笔记，自动保存，支持正文搜索、预览和手动导出 .md。
- 添加本地文件后按文件名查找，在资源管理器中定位。移出列表不会删除原文件。当前只支持本地盘符路径。
- 启动计算器、记事本、资源管理器和系统截图工具。Alt + A 进入截图工具页，Alt + Q 打开内置术语表。
- Alt + V 打开剪贴板，点击读取后在内存中保留最近 30 条文本。退出即清空。
- 除 Alt + Space 外快捷键只在应用内生效。右上角关闭按钮隐藏到托盘，右键托盘图标可退出。

## 本地数据

单文件免安装版依赖 WebView2。笔记、已添加文件的路径、最近记录和偏好保存在 WebView2 的 localStorage，默认位于系统本地应用数据目录下的 io.github.lunarainy.luna-desktop 配置目录。数据不随 exe 移动，未加密。请及时导出重要笔记，清理 WebView2 数据前先备份。建议只运行一个实例。应用不上传文件或笔记。

## 构建与验证

Windows x64，Visual Studio 2022 C++ 工具链、Windows SDK、Rust stable MSVC、Node 24、pnpm 11、Edge 与 WebView2。

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm tauri dev
# 退出开发实例后生成免安装程序
pnpm tauri build --no-bundle
```

产物位于 src-tauri/target/release/luna-desktop.exe。测试在独立 Edge 会话中检查六种窗口宽度、Markdown 编辑与预览、刷新持久化、搜索和固定。托盘、全局快捷键、系统文件对话框和应用启动需在 Windows 单独验证。

## 后续计划

优先实现独立搜索浮窗、文件索引与本地 Markdown 目录同步。原生 OCR、全局划词翻译、自动剪贴板监听、自定义应用扫描、插件运行时尚未实现。
