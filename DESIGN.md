# pi Desk GUI — 设计文档 V2

> 综合调研：t3code / hermes-desktop / Codex Desktop / Claude Code Desktop / Cursor 源码与设计文章
> 审美基线：taste-skill (minimalist + soft 变体)
> 日期：2026-08

## 一、设计共识（来自 5 大产品的收敛）

调研结论：2025-2026 年 AI coding agent 桌面端已经形成设计共识（来源：jacar.es 设计共识文、setproduct AI chat 界面解剖、Codex/Claude/Cursor 官方文档与 issue 反馈）。

### 五大操作原则
1. **探索性任务用 chat 为主界面**，消息流是产品核心，max-width ~720-768px
2. **长任务走后台 agent 模式**：任务 >30s 时后台执行 + 进度面板，不阻塞对话（Copilot/Devin/Cursor 已收敛）
3. **决策空间有限时用结构化控件**（模型选择、权限模式、approval 按钮），开放时用对话
4. **并行工作线程**：侧栏多线程列表，按上下文/项目组织，可归档/恢复/对比
5. **不可逆操作需显式确认**：commit/delete 等要人类确认，dry-run 看 diff 再应用

### AI chat 界面九大区域（setproduct 解剖）
1. 会话列表（左 rail，自动标题 + 时间戳 + 模型 tag）
2. 头部（模型选择器、会话标题、每会话设置）
3. 消息流（max-width 720-768px，这是全部产品）
4. 用户消息（右对齐/视觉区分，**可编辑 = fork**）
5. 助手消息（富 Markdown、代码块 + copy）
6. 输入 composer（多行、附件、模型、Cmd+Enter 发送）
7. **Stop/Regenerate 控制（非协商项）**
8. 消息级操作（hover 显示 copy/edit/apply）
9. 建议 chips（探索时有用）

### 消息状态机（必须完整）
queued → thinking(折叠, 诚实标注) → streaming(blinking caret) → complete / error(具体原因+恢复动作) / stopped(保留部分输出 + Continue/Regenerate)

## 二、流式渲染关键规范
- **thinking 与正文分离**：thinking 是独立折叠区（默认折叠），诚实标注 "Thinking"，不是模糊的 "Working on it"。**这是用户点名的问题，v1 的 thinking 打到了正文里。**
- blinking caret：streaming 时消息末尾有光标，防止"暂停的流"和"完成的流"无法区分
- markdown 增量解析：代码块在闭合 fence 前显示纯文本，闭合后二次高亮
- auto-scroll 规则：仅当视口距底部 <100px 时自动滚，用户上滚后锁定 + 显示 "Jump to latest"
- token 批处理 30-60ms 渲染窗口，避免每 token 重排
- Stop 按钮位置：composer 附近，streaming 结束即隐藏

## 三、工具调用展示（Codex/Claude/Cursor 的共识）
- **工具调用折叠卡片**：collapsed params + summarized results（Codex issue #32555、Claude issue #36462 都要求这个）
- 工具输出默认折叠为单行摘要，点击展开（Claude terminal UI 的 ▸ 模式）
- 每类工具专用渲染：write/edit → diff 视图；bash → 终端式输出；read → 文件摘要
- **变更文件树**（ChangedFilesTree，t3code）：一轮 turn 结束显示改了哪些文件 + diff stat
- 工具状态色：running(蓝) / done(绿) / error(红)

## 四、布局（综合 t3code 三栏 + Claude 拖拽布局 + 设计共识）

```
┌─────────┬─────────────────────┬──────────────┐
│ 左栏     │ 中央：消息流          │ 右面板(可开合) │
│ 会话列表 │   (max-w ~760)      │  · 变更文件   │
│ + 新建   │   · 消息 + 工具卡片   │  · diff 视图  │
│ + 模型   │   · composer        │  · 终端       │
│         │                     │  · 进度面板    │
└─────────┴─────────────────────┴──────────────┘
```

- 左栏：会话列表（自动标题、时间戳、当前高亮）、新建会话、底部模型选择 + 上下文用量条
- 中央：消息流（对齐 720-768px）+ 底部 composer
- 右面板：变更文件树 → 点击打开 diff / 终端 / agent 进度（后台模式）

## 五、引擎预加载（用户点名要求）
- **应用启动即 spawn pi 引擎**（无需点 Start）
- 用最近一次 cwd 自动启动，状态显示在头部（connected/loading/error + 重试）
- 启动失败不阻塞 UI，显示错误 banner + 重试按钮

## 六、功能清单（V2 目标，按优先级）

### P0（原型已实现）
- [x] 引擎自动预加载（去掉 Start 按钮）
- [x] thinking 折叠区（与正文分离）
- [x] 工具调用折叠卡片（collapsed → 展开）
- [x] 消息状态机（queued/streaming/complete/error/stopped）
- [x] Stop / Regenerate 按钮
- [x] 会话列表（标题/时间戳/高亮/新建）
- [x] 视觉升级（taste-skill 规范）

### V3 布局变更（用户反馈）
- [x] **模型选择 + 上下文条移出侧栏 → 底部状态栏**（StatusBar 承载：引擎状态、模型 picker、上下文用量条、设置入口）
- [x] **首页（HomePage）**：空会话时的 hero —— 目录输入 + 最近目录 + 快速开始（t3code DraftHeroHeadline 模式）
- [x] **设置页（SettingsOverlay）**：全屏 overlay，左侧导航 + 右侧内容（hermes OverlaySplitLayout 模式），分区 General/Appearance/Models/Providers/Sessions/Keybindings/About
- [x] **Tabbed 右面板**（t3code RightPanelTabs）：Diff/Terminal/Files 并存 tab
- [x] **Overlay composer**（t3code）：消息可滚到输入框下，scroll-to-end pill

### 布局（V3）
```
┌─会话侧栏──┬─消息流(max-w 760)────────┬─tabbed 右面板─┐
│ 列表+新建 │  header(会话标题/模型)    │ Diff|终端|文件  │
│          │  消息/thinking/工具卡片    │               │
│          │  overlay composer         │               │
├──────────┴──────────────────────────┴───────────────┤
│ 底部状态栏：引擎状态 · 上下文条 · 模型选择 · 设置        │
└──────────────────────────────────────────────────────┘
```

## 七、技术栈（保持，微调）
- Electron 39 + React 18 + Vite + Tailwind 4（不变）
- 新增：`motion`（动画）、shiki（代码高亮）、@tabler/icons-react（图标，taste-skill 推荐 Phosphor/tabler，弃 lucide）
- 状态：React useReducer 已够，不引入重型状态库（V2 不需要 effect-ts 那套）
