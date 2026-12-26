# Luna Desktop

Windows 11 个人工作台 · Tauri 2 + Rust + React + TypeScript

## 0.2.0 · 2026-12-26

- 分栏工作台。左侧是工具和系统目录，中间是固定项与最近使用，右侧是资源库和 Markdown 预览。标题栏可折叠预览栏，宽度不超过 1100 时自动隐藏。文件夹快捷入口打开系统资源管理器。
- Alt + Space 唤起独立搜索浮窗，冲突时尝试 Alt + Shift + Space。窗口内可用 Ctrl + K。方向键选中，回车打开，Esc 或失焦隐藏。可用 apps:、files:、notes:、cmd: 限定搜索类型。输入关键词或选择应用类别即可查找开始菜单 .lnk，启动时建立内存索引，不扫描整盘。
- Alt + V 进入剪贴板页。点击「开启自动记录」后，通过 Windows 变更通知收集最近 50 条去重文本，支持暂停、筛选、复制、移除和清空。仅开关状态持久化，记录退出即清空。跳过明确禁止收集的格式与过长文本，无法识别所有密码，处理敏感信息前请暂停。
- Alt + A 进入本地 OCR 页。截取 Luna 所在显示器后在预览中框选，或导入、粘贴图片。依赖 Windows 简体中文或英语 OCR 语言组件，图片不会上传，选区最长边超过 4096 像素时自动缩小。可校对、复制、存为笔记。切换页面会清除未保存的识别内容。
- Alt + N 新建 Markdown 笔记，自动保存，支持正文搜索、预览和手动导出 .md。Alt + Q 打开内置术语表。
- 添加本地文件后按文件名查找，在资源管理器中定位。移出列表不会删除原文件。当前只支持本地盘符路径。
- 除浮窗唤醒键外快捷键只在应用内生效。右上角关闭按钮隐藏到托盘，右键托盘图标可退出。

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

产物位于 src-tauri/target/release/luna-desktop.exe。pnpm test 在隔离的 Edge 会话中检查六种窗口宽度、Markdown 编辑与预览、刷新持久化、搜索和固定，并模拟 IPC 检查分类检索、剪贴板去重、上限、暂停和清空。

## 实现参考

- [Seelen UI 应用搜索](https://github.com/eythaann/seelen-ui/blob/63c14f89965861fda4fc0b813757e6740df0c0de/src/ui/svelte/apps-menu/state/search.svelte.ts) 与 [剪贴板模块](https://github.com/eythaann/seelen-ui/blob/63c14f89965861fda4fc0b813757e6740df0c0de/src/background/system_modules/clipboard/application/windows.rs) 的分类前缀和事件处理思路。
- [Flow Launcher](https://github.com/Flow-Launcher/Flow.Launcher/blob/dev/Flow.Launcher/MainWindow.xaml.cs) 的失焦隐藏交互。
- [Ditto](https://github.com/sabrogden/Ditto/blob/master/src/ClipboardViewer.cpp) 的 Windows 剪贴板通知与排除格式。
- [PowerToys](https://github.com/microsoft/PowerToys/blob/main/src/modules/AdvancedPaste/AdvancedPaste/Helpers/OcrHelpers.cs) 的 Windows OCR 语言选择与位图识别流程。

## 验证记录与后续

Windows 11 x64 本机已完成免安装版构建、独立窗口搜索和命令回传、中文与英文测试图识别、监听开关验证。真实跨程序复制、受保护桌面和多显示器截图仍需实测。后续考虑本地 Markdown 目录同步、文件索引和全局划词翻译。
