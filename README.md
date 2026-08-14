# pi-plus

基于 [pi](https://github.com/earendil-works/pi-coding-agent)（本地 monorepo `@earendil-works/pi-coding-agent`）的桌面端 GUI。用 Electron 包一层壳，把 pi 这个 TUI 编码代理变成可视化聊天界面，同时保留它作为完整 coding agent 的全部能力（会话、工具调用、多模型、thinking 控制）。

## 特性

- **引擎自动预加载**：应用启动即 spawn pi 引擎，无需手动 Start，头部状态栏显示 connected / loading / error
- **会话管理**：会话列表（自动标题 + 时间戳 + 当前高亮）、新建/切换、跨项目历史会话（SessionManager）
- **流式消息**：thinking 与正文分离（独立折叠区）、streaming blinking caret、消息状态机（queued → thinking → streaming → complete / error / stopped）、Stop / Regenerate
- **工具调用折叠卡片**：write/edit/bash 等工具参数与结果折叠为摘要，点击展开；每类工具专用渲染
- **右面板（5 大交互能力）**：Terminal（node-pty 真实交互 PTY）/ Files（目录树浏览+读/写，带路径穿越防护）/ Diff（真实 git diff vs HEAD，+/− 着色）/ Browser（内嵌 webview 预览 app dev server）/ Agents（当前 agent 实时状态：streaming/model/thinking/context）并存，可拖拽调宽、可开合
- **模型选择 + thinking 等级**：从引擎拉取可用模型与 thinking levels，动态切换
- **首页（HomePage）**：空会话 hero —— 目录输入、最近目录、快速开始
- **设置页（SettingsOverlay）**：全屏 overlay，分区 General / Appearance / Models / Providers / Sessions / Keybindings / About

## 技术栈

| 层 | 选型 |
| ---- | ------ |
| 运行时 | Electron 39 |
| 框架 | React 18 + Vite 5 |
| 样式 | Tailwind CSS 4 |
| 动效 | motion |
| 图标 | @tabler/icons-react |
| 字体 | Geist + Geist Mono |
| 终端 | node-pty + @xterm/xterm |
| 引擎 | @earendil-works/pi-coding-agent（RpcClient + SessionManager） |

## 原生模块构建（node-pty）

右面板 Terminal 用 `node-pty`（原生模块）实现真实交互 PTY。Windows 上需用 `@electron/rebuild` 为 Electron 39 的 ABI 重建，且本机 VS2022 缺 Spectre-mitigation 库时会报 `MSB8040`；已通过把 `node_modules/node-pty/binding.gyp` 与 `deps/winpty/src/winpty.gyp` 中的 `SpectreMitigation: 'Spectre'` 改为 `'false'` 规避。重装依赖后需重新应用该补丁并执行：

```bash
npm i -D @electron/rebuild
npx electron-rebuild -f -w node-pty
```

架构上 renderer 不直接 import 任何 pi 包，全部通过 `preload` 暴露的 `window.pi`（contextBridge IPC）与主进程通信，主进程用 `RpcClient` 以子进程方式 spawn pi CLI。

## 目录结构

```
src/
  main/index.ts        # Electron 主进程：spawn pi RpcClient、IPC handlers、会话列出
  preload/index.ts     # contextBridge 暴露 window.pi（renderer 唯一的 pi 出口）
  renderer/src/
    App.tsx            # 状态编排（引擎生命周期/会话/模型/transcript/右面板）
    transcript.ts      # 引擎事件 → 块状 transcript 归约器 + 历史重建
    components/        # UI 组件（Sidebar/MessageRow/ToolCard/Composer/RightPanel/HomePage/Settings/StatusBar/ModelPicker…）
scripts/               # smoke / verify 脚本（引擎连通性、工具渲染、transcript）
out/                   # 构建产物（由 electron-vite 生成）
```

## 环境要求

- Node.js ≥ 20（建议 22）
- Windows（v0.1.0 仅提供 Windows 安装包；终端 PTY 基于 node-pty）

## 开发

```bash
npm install
npm run dev        # electron-vite dev：主进程 + preload + renderer 热重载
```

打开后：首页输入工作目录 → 引擎自动连接 → 开始对话。

### 纯 UI 预览（无需引擎）

```bash
npm run prototype
```

仅预览 renderer UI 壳（无 `window.pi`），用于快速调样式/布局。

## 构建

```bash
npm run build       # electron-vite build → out/
npm run typecheck   # node + web 双端类型检查
```

`build` 只产出 `out/`（未打包）。pi 相关包在 main 进程构建时保持 external（不打包），运行时由子进程从 `node_modules` 解析 —— 参见 `electron.vite.config.ts` 中的说明。

## 打包安装

```bash
npm run dist       # electron-vite build + electron-builder → dist/pi-plus-<version>-setup.exe
```

NSIS x64 助手式安装器（可选安装目录、per-user）。配置见 `electron-builder.yml`。

两点打包相关的硬约束：

1. **asar 关闭**：主进程用 `RpcClient` 以 `node <cli.js>` 子进程方式 spawn pi 引擎，外部 node 进程读不到 `app.asar` 内的文件，所以应用以真实目录树分发（`resources/app`），与开发态一致。
2. **目标机需要 Node.js**：引擎子进程用系统 PATH 里的 `node` 启动，安装后运行需目标机装有 Node.js ≥ 20。

## 设计参考

界面与交互设计调研了 t3code、hermes、Codex / Claude / Cursor 的桌面端共识，完整设计文档见 [DESIGN.md](./DESIGN.md)。
