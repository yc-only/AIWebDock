# AIWebDock

一个轻量级桌面悬浮入口，将 ChatGPT、Claude、Gemini、DeepSeek、Kimi、豆包等主流 AI 网页聊天门户聚合在一起。点击选择 AI，在内置 Chromium 窗口中直接打开官网，本地持久化保存登录态，无需 API Key。

## 核心特性

- **常驻悬浮球**：小尺寸、半透明、可拖拽，不占任务栏，靠近屏幕左/右/上边缘自动缩起，鼠标悬停滑出。
- **单/双击快捷交互**：
  - 单击悬浮球：弹出 AI 选择面板（支持最近使用排序、方向键 / 数字键选择）。
  - 双击悬浮球：直接打开最近一次使用的 AI。
  - 右键悬浮球：快速切换主题、置顶、添加 AI、刷新、进入设置或退出。
- **多标签独立会话**：内置 Chromium `WebContentsView`，每个 AI 入口使用独立的持久化分区（`persist:ai-<id>`），登录一次后自动保存会话，切换标签不丢失输入与页面状态。
- **收起回球**：关闭或最小化主窗口时不退出应用，而是回到悬浮球，下次点击即刻恢复。
- **全局快捷键 & 开机启动**：默认 `Ctrl+Shift+Space`（macOS 为 `Cmd+Shift+Space`）随时唤出/隐藏选择面板，可在设置中自定义。
- **主题切换**：支持「跟随系统 / 亮色 / 暗色」，同步作用于应用界面与内嵌网页的配色偏好。
- **自由扩展**：内置 10 个常见 AI 入口，支持自定义添加任意网页 URL、拖拽排序、自定义图标与清除单入口登录数据。

## 隐私与边界

- 所有配置与会话数据均仅保存在本机，不上传账号密码，不代理聊天内容。
- 不做 API 聚合或服务端转发，不破解官网限制（部分站点可能会触发自身的登录或人机校验）。

## 本地开发与构建

环境要求：Node.js 20+。

```bash
# 安装依赖
npm install

# 开发模式启动
npm run dev

# 类型检查与单元测试
npm run typecheck
npm test

# 构建生产包
npm run build

# 打包桌面端安装包（在对应平台运行）
npm run dist:win     # Windows (NSIS 安装包 + 便携版)
npm run dist:mac     # macOS (DMG)
npm run dist:linux   # Linux (AppImage + deb)
```

## 技术栈

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/) + TypeScript
- 原生 HTML/CSS/TS 渲染层，无前端框架依赖
- [Vitest](https://vitest.dev/) 单元测试 + [electron-builder](https://www.electron.build/) 打包

## License

[MIT](./LICENSE)
