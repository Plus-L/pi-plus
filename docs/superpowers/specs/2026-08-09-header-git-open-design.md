# Header 美化 + Git Action + Open 菜单 — 设计文档

日期: 2026-08-09 · 状态: approved (user confirmed scope, AI-generation approach, brand retention)

## 目标

参考 t3code (`apps/web/src/components/chat/ChatHeader.tsx` 的 GitActionsControl /
OpenInPicker 模式)，把 pi-plus 的 TitleBar 从"死按钮"变成真功能：

1. **Git Action**：分支按钮显示真实分支名，菜单提供 Commit / Push / Pull /
   Create Branch / Open PR，另加 AI 生成 commit 消息按钮。
2. **Open 菜单**：VS Code / Cursor / 资源管理器 三个打开目标，真实生效。
3. **美化 + 图标**：header 组件改用 lucide-react + 品牌 SVG（VS Code、Cursor
   logo），t3code 同款观感。仅 header 相关组件换图标，应用其余部分保持 tabler。

## 决策记录

- Git 范围 = commit/push/pull + Create Branch + Open PR（gh 未装/未登录时禁用并
  显示原因）+ AI 生成 commit 消息按钮。
- AI 生成方案 A：在当前会话跑 `client.promptAndWait`，生成过程可见于聊天
  （用户可见生成依据），回复文本填进 commit 消息输入框。不建隐藏会话。
- Header 左簇保留 "π pi-plus" 品牌区不动；cwd 路径不在 header 展示。
- 图标：header 换 lucide；品牌 SVG 手写（simple-icons 路径），不引新依赖。
- Open 目标：VS Code + Cursor + 资源管理器，不包含浏览器。

## 架构

```
src/main/git.ts        新增 IPC: git:info / git:run / git:commitMessage / git:gh
                       复用现有 root 状态与 git-status parsePorcelain
src/preload/index.ts   暴露 gitInfo / gitRun / gitCommitMessage / gitGh /
                       openPath（main 已有 pi:openPath handler，只补 preload）
src/renderer/.../TitleBar.tsx        接入新组件，窗口控制不变
src/renderer/.../GitActionsControl.tsx  新组件（分支按钮 + 菜单 + Commit 对话框）
src/renderer/.../OpenMenu.tsx        重写：双按钮模式 + 品牌图标 + 禁用态
src/renderer/.../brandIcons.tsx      新文件：VS Code / Cursor 品牌 SVG
```

### IPC 契约（preload 为唯一 ground truth）

| channel | main 行为 | 返回 |
| --- | --- | --- |
| `git:info` | `rev-parse --abbrev-ref HEAD` + `rev-parse --abbrev-ref @{u}` (upstream, 容错) + `git status --porcelain -z` 改动数 | `{ok, branch?, upstream?, changes, isRepo}` |
| `git:run` | execFile git，action ∈ commit/push/pull/checkout-branch | `{ok, error?}`（error 为 stderr 尾部） |
| `git:commitMessage` | staged diff（无则全量），截断 8KB；`client.promptAndWait(指令)`；提取最后一条 assistant 文本（`message_end` / 累积文本）；无 client 时返回 `{ok:false}` | `{ok, message?}` |
| `git:gh` | `gh --version` 探测，结果缓存 30s | `{ok: boolean}` |

`git:run` 参数:

- `commit` → `git commit -m <msg>`（-m 多段合并）
- `push` → `git push`
- `pull` → `git pull`
- `checkout-branch` → `git checkout -b <name>`

commit 时若工作区有未 stage 文件：先 `git add -A` 再 commit（对话框的文件多选
是可选简化——v1 全量 add，见"简化说明"）。

### renderer 组件

**GitActionsControl**（新）

- 挂载 + focus（250ms debounce，t3code 同款）时拉 `gitInfo`。
- 按钮：`GitBranch` lucide 图标 + 分支名 + chevron；非 repo 时显示 `—` 并禁用。
- 菜单（t3code 精简禁用逻辑，hover 显示原因）：
  - `Commit…`：changes===0 禁用（"工作区干净"）。打开对话框：文件多选列表
    （checkbox，来自 gitStatus）+ 消息 textarea + ✨ 生成按钮 + 提交/取消。
  - `Push`：无 upstream 且无 origin / ahead===0 / 有未提交改动 时禁用。
  - `Pull`：始终可用。
  - `Create Branch…`：小对话框输入分支名，回车创建并切换到新分支。
  - `Open PR`：`gitGh()` 为 false 或分支无 upstream 时禁用（"需要 gh CLI" /
    "先推送分支"）。可用时 `gh pr create --fill`（在当前进程 spawn，stdout 给
    URL 后 shell.openExternal 打开）。
- 每次 git 操作成功后重新拉 `gitInfo` + 刷新 FilesSurface 的 gitStatus。

**OpenMenu**（重写）

- 双按钮（t3code OpenInPicker 同款）：主按钮 = 首选编辑器图标（点击直接打开），
  分隔线 + chevron 按钮 = 目标菜单。
- 目标：VS Code / Cursor（main 探测 `code` / `cursor` CLI 可用性，缓存 30s，
  `git:gh` 同款机制）、资源管理器（`shell.openPath(cwd)`）。
- 不可用目标：菜单项禁用 + 说明文字（"未检测到 VS Code CLI"）。
- 首选编辑器存 localStorage，默认 VS Code。

**TitleBar**：左簇不动；右簇 git 按钮替换为 GitActionsControl；OpenMenu 换成
重写版；窗口控制不变。

### 错误处理

- 所有 git IPC 错误都转为 `{ok:false, error}`，renderer 用 toast 风格提示
  （复用现有 popup 模式，不引 toast 库）。
- `promptAndWait` 失败/超时：返回 `{ok:false}`，生成按钮恢复可用。
- `promptAndWait` 会向聊天写入一条 user + assistant 消息——这是已接受的方案 A
  行为，spec 记录，不算 bug。

### 依赖

- 新增 `lucide-react`（唯一新依赖）。
- 品牌 SVG 手写，不引 simple-icons 包。

### 简化说明（ponytail）

- Commit 对话框 v1 的文件多选仅控制"是否列入消息依据"，实际提交仍全量
  `git add -A`——真正按文件提交等有需求再加。
- 不做 ahead/behind 数值显示，只做 push/pull 禁用逻辑判断。
- Open PR 只支持 `gh pr create --fill` 一条路，不做 provider 发现/多账号
  （pi-plus 无账号体系，gh 即唯一通道）。
- PR URL 打开用 shell.openExternal，不引 openPullRequestLink 式逻辑。

## 验证

1. `npm run typecheck`（node + web 均过）。
2. `test_git_porcelain.ts` 扩展：分支解析/upstream 容错断言。
3. 手动 smoke：开 app → 分支名显示 → commit（含 ✨ 生成消息）→ push → pull →
   create branch → open pr（gh 未装时显示禁用原因）→ Open 菜单三个目标。
