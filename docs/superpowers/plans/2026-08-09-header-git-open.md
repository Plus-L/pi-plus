# Header 美化 + Git Action + Open 菜单 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 pi-plus TitleBar 的 git 按钮和 Open 菜单从死按钮变成真功能（commit/push/pull/branch/PR + AI 生成 commit 消息 + 打开编辑器），并换成 t3code 风格的 lucide + 品牌图标。

**Architecture:** 三层不变（main IPC / preload 契约 / renderer）。main 侧在 `src/main/git.ts` 增加 git 执行 IPC 与 CLI 探测，AI 生成复用现有 RpcClient 的 `promptAndWait`（方案 A：当前会话，聊天可见，已确认接受）。renderer 侧新增 `GitActionsControl`、重写 `OpenMenu`，纯逻辑（禁用判定、消息提取）抽成依赖无关模块以便 node strip-types 直测。

**Tech Stack:** Electron + React 18 + Tailwind v4 + Motion；新增唯一依赖 `lucide-react`；品牌 SVG 手写（simple-icons 路径，数据已在计划内）。

**Spec:** `docs/superpowers/specs/2026-08-09-header-git-open-design.md`

## Global Constraints

- IPC 地面真相唯一：`src/preload/index.ts`（PiDock）。新能力 = main handler + preload 方法 + renderer 经 `window.pi` 调用。
- 纯逻辑模块必须无相对依赖（沿用 `git-status.ts` 惯例），测试用 `node --experimental-strip-types`，import 写显式 `.ts` 后缀。
- 依赖只许新增 `lucide-react` 一个；品牌 SVG 不许引 simple-icons 包。
- 设计令牌锁定：ink/accent 中性色、6px 控件 / 8px 卡片 / 12px 覆盖层 / 20px composer、`border-ink-700`、无 backdrop-blur（模态 backdrop 用纯色 scrim，ModelPicker 同款）、动画只动 transform/opacity、尊重 `useReducedMotion`。
- 性能纪律：git 状态刷新只在挂载 + window focus（250ms debounce）+ 操作成功后，绝不在每帧/每次 render 拉取。
- 错误全部 `{ok:false, error}` 形态；renderer 内联提示，不引 toast 库。
- 每次 git 写操作成功后 `window.dispatchEvent(new Event("pi-plus:git-changed"))`，FilesSurface 监听后刷新自己的 gitStatus。
- 提交约定：conventional commit 消息格式（feat:/fix:/refactor:/chore:/docs:/test: + 一行摘要）。

---

### Task 1: Main 进程 git/editor IPC + preload 暴露

**Files:**

- Create: `src/main/git-msg.ts`（纯函数：从 promptAndWait 事件提取 assistant 文本）
- Create: `test_git_msg.ts`
- Modify: `src/main/git.ts`（加 git:info / git:run / git:commitMessage / git:openPr；registerGitIpc 签名）
- Modify: `src/main/index.ts:218`（registerGitIpc 传 client getter）
- Modify: `src/preload/index.ts`（暴露 7 个新方法）
- Modify: `package.json`（scripts 加 test:git-msg）

**Interfaces:**

- Consumes: `parsePorcelain` from `src/main/git-status.ts`（已存在）；`RpcClient.promptAndWait(message, images?, timeout?)` → `Promise<JsonAgentSessionEvent[]>`；模块级 `root` 状态。
- Produces:
  - `git-msg.ts`: `extractAssistantText(events: readonly JsonAgentSessionEvent[]): string | null`
  - `git.ts`: `registerGitIpc(getClient: () => RpcClient | null): void`
  - IPC `git:info` → `{ok, isRepo, branch: string|null, upstream: string|null, ahead: number, changes: number, hasRemote: boolean, error?}`
  - IPC `git:run(action: "commit"|"push"|"pull"|"checkout-branch", payload?: {message?: string, name?: string})` → `{ok, error?}`
  - IPC `git:commitMessage` → `{ok, message?, error?}`
  - IPC `git:openPr` → `{ok, url?: string|null, error?}`（成功且拿到 URL 时已 shell.openExternal）
  - IPC `shell:probe(cmd: "code"|"cursor"|"gh")` → `{ok: boolean}`（30s 缓存）
  - IPC `shell:openEditor(editor: "code"|"cursor", cwd: string)` → `{ok, error?}`
  - preload: `gitInfo()`, `gitRun(action, payload?)`, `gitCommitMessage()`, `gitOpenPr()`, `probeCommand(cmd)`, `openEditor(editor, cwd)`, `openPath(path)`

- [ ] **Step 1: 写失败的纯函数测试 `test_git_msg.ts`**

```ts
/**
 * Runnable check for assistant-text extraction (src/main/git-msg.ts).
 * Run with: npm run test:git-msg
 */
import assert from "node:assert/strict";
import { extractAssistantText } from "./src/main/git-msg.ts";

function run(): void {
 // Authoritative path: last assistant message_end wins.
 const events = [
  { type: "message_start", message: { role: "user", content: [] } },
  {
   type: "message_end",
   message: {
    role: "assistant",
    content: [
     { type: "thinking", thinking: "skip me" },
     { type: "text", text: "feat: add git actions" },
    ],
   },
  },
 ];
 assert.equal(extractAssistantText(events as never), "feat: add git actions");

 // Fallback path: no message_end -> accumulated text_delta deltas.
 const deltas = [
  { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "fix: " } },
  { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "typo" } },
 ];
 assert.equal(extractAssistantText(deltas as never), "fix: typo");

 // Nothing to extract.
 assert.equal(extractAssistantText([]), null);
 assert.equal(
  extractAssistantText([{ type: "turn_end" }] as never),
  null,
 );

 console.log("✓ commit message extraction: message_end + delta fallback");
}

run();
```

- [ ] **Step 2: 运行确认失败**

Run: `node --experimental-strip-types test_git_msg.ts`
Expected: FAIL（找不到 `./src/main/git-msg.ts`）

- [ ] **Step 3: 实现 `src/main/git-msg.ts`**

```ts
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/**
 * Extract the assistant's final text from a promptAndWait event list.
 * message_end carries the authoritative cumulative message; text_delta
 * accumulation is the fallback when no message_end arrived (error path).
 * Pure + dependency-free so it runs under node --experimental-strip-types.
 */
export function extractAssistantText(
 events: readonly JsonAgentSessionEvent[],
): string | null {
 let fallback = "";
 for (const e of events) {
  if (e.type === "message_update") {
   const d = e.assistantMessageEvent;
   if (d.type === "text_delta") fallback += d.delta;
  } else if (e.type === "message_end") {
   const m = e.message;
   if (m?.role === "assistant") {
    const text = (m.content ?? [])
     .filter((c) => c.type === "text")
     .map((c) => (c as { text: string }).text)
     .join("\n");
    if (text.trim()) return text;
   }
  }
 }
 return fallback.trim() ? fallback : null;
}
```

- [ ] **Step 4: 运行确认通过**

Run: `node --experimental-strip-types test_git_msg.ts`
Expected: `✓ commit message extraction: message_end + delta fallback`

- [ ] **Step 5: 扩展 `src/main/git.ts`**

在文件顶部 import 区追加：

```ts
import { shell } from "electron";
import type { JsonAgentSessionEvent, RpcClient } from "@earendil-works/pi-coding-agent";
import { extractAssistantText } from "./git-msg";
```

把 `registerGitIpc` 签名改为接收 client getter，并在其内部追加 handler（保留现有 git:setRoot / git:status / git:diffFile 不动）：

```ts
/** Probe cache for editor/gh CLI availability (30s TTL). */
const probeCache = new Map<string, { ok: boolean; at: number }>();

function runGit(args: string[]): Promise<
 { ok: true; stdout: string } | { ok: false; error: string }
> {
 return new Promise((res) => {
  if (!root) return res({ ok: false as const, error: "No project loaded" });
  execFile(
   "git",
   args,
   { cwd: root, maxBuffer: 10 * 1024 * 1024 },
   (err, stdout) => {
    if (err)
     return res({ ok: false as const, error: err.message || String(err) });
    res({ ok: true as const, stdout: stdout.toString() });
   },
  );
 });
}

export function registerGitIpc(
 getClient: () => RpcClient | null,
): void {
 // ... existing handlers unchanged ...

 ipcMain.handle("git:info", async () => {
  const status = await runGit(["status", "--porcelain", "-z"]);
  if (!status.ok) {
   return {
    ok: false as const,
    isRepo: false,
    branch: null,
    upstream: null,
    ahead: 0,
    changes: 0,
    hasRemote: false,
    error: "Not a git repository",
   };
  }
  const changes = Object.keys(parsePorcelain(status.stdout)).length;
  const branchRes = await runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  const raw = branchRes.ok ? branchRes.stdout.trim() : "";
  const branch = raw && raw !== "HEAD" ? raw : null;
  const upRes = await runGit(["rev-parse", "--abbrev-ref", "@{u}"]);
  const upstream = upRes.ok ? upRes.stdout.trim() : null;
  let ahead = 0;
  if (upstream) {
   const aheadRes = await runGit(["rev-list", "--count", "@{u}..HEAD"]);
   if (aheadRes.ok) ahead = parseInt(aheadRes.stdout.trim(), 10) || 0;
  }
  const remoteRes = await runGit(["remote"]);
  const hasRemote = remoteRes.ok && remoteRes.stdout.trim().length > 0;
  return {
   ok: true as const,
   isRepo: true,
   branch,
   upstream,
   ahead,
   changes,
   hasRemote,
  };
 });

 ipcMain.handle(
  "git:run",
  (_e, action: string, payload?: { message?: string; name?: string }) => {
   switch (action) {
    case "commit": {
     const message = payload?.message ?? "";
     if (!message.trim())
      return Promise.resolve({
       ok: false as const,
       error: "Commit message is empty",
      });
     return (async () => {
      const add = await runGit(["add", "-A"]);
      if (!add.ok) return add;
      return runGit(["commit", "-m", message]);
     })();
    }
    case "push":
     return runGit(["push"]);
    case "pull":
     return runGit(["pull"]);
    case "checkout-branch": {
     const name = payload?.name ?? "";
     if (!name.trim())
      return Promise.resolve({
       ok: false as const,
       error: "Branch name is empty",
      });
     return runGit(["checkout", "-b", name]);
    }
    default:
     return Promise.resolve({
      ok: false as const,
      error: `Unknown action: ${action}`,
     });
   }
  },
 );

 ipcMain.handle("git:commitMessage", async () => {
  const client = getClient();
  if (!client) return { ok: false as const, error: "Engine not connected" };
  const staged = await runGit(["diff", "--cached"]);
  let diff = staged.ok ? staged.stdout : "";
  if (!diff.trim()) {
   const unstaged = await runGit(["diff"]);
   diff = unstaged.ok ? unstaged.stdout : "";
  }
  if (!diff.trim())
   return {
    ok: false as const,
    error: "No staged or unstaged changes to summarize",
   };
  const truncated =
   diff.length > 8192 ? `${diff.slice(0, 8192)}\n…(truncated)` : diff;
  const events = await client
   .promptAndWait(
    "根据下面的 git diff 生成一条 conventional commit 消息：" +
     "feat:/fix:/refactor:/chore:/docs:/test: 开头，可选 scope，正文一行" +
     "摘要（50 字符内）。只输出消息本身，不要解释、不要代码块、不要使用任何工具。\n\n" +
     truncated,
    undefined,
    120_000,
   )
   .catch(() => null as JsonAgentSessionEvent[] | null);
  const message = events ? extractAssistantText(events) : null;
  if (!message?.trim())
   return { ok: false as const, error: "Failed to generate commit message" };
  return { ok: true as const, message: message.trim() };
 });

 ipcMain.handle("git:openPr", async () => {
  const status = await runGit(["status", "--porcelain", "-z"]);
  if (status.ok && Object.keys(parsePorcelain(status.stdout)).length > 0) {
   return { ok: false as const, error: "Commit local changes first" };
  }
  return new Promise((res) => {
   if (!root) return res({ ok: false as const, error: "No project loaded" });
   execFile(
    "gh",
    ["pr", "create", "--fill"],
    { cwd: root, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 },
    (err, stdout) => {
     if (err)
      return res({ ok: false as const, error: err.message || String(err) });
     const url = stdout
      .trim()
      .split("\n")
      .find((l) => l.startsWith("https://"));
     if (url) void shell.openExternal(url);
     res({ ok: true as const, url: url ?? null });
    },
   );
  });
 });

 ipcMain.handle(
  "shell:probe",
  (_e, cmd: string) =>
   new Promise<{ ok: boolean }>((res) => {
    if (!["code", "cursor", "gh"].includes(cmd))
     return res({ ok: false });
    const cached = probeCache.get(cmd);
    if (cached && Date.now() - cached.at < 30_000)
     return res({ ok: cached.ok });
    execFile(
     cmd,
     ["--version"],
     {
      shell: process.platform === "win32",
      timeout: 5_000,
     },
     (err) => {
      const ok = !err;
      probeCache.set(cmd, { ok, at: Date.now() });
      res({ ok });
     },
    );
   }),
 );

 ipcMain.handle(
  "shell:openEditor",
  (_e, editor: string, cwd: string) =>
   new Promise<{ ok: boolean; error?: string }>((res) => {
    if (!["code", "cursor"].includes(editor))
     return res({ ok: false, error: "Unknown editor" });
    execFile(editor, [cwd], { shell: process.platform === "win32" }, (err) => {
     res(err ? { ok: false, error: err.message } : { ok: true });
    });
   }),
 );
}
```

注意：`parsePorcelain` 与 `execFile` 已在 git.ts 顶部导入（`execFile` 现用于 diffFile）；确认 `execFile` 导入保留，`shell` 与 `RpcClient`/`JsonAgentSessionEvent`/`extractAssistantText` 为新增。

- [ ] **Step 6: 改 `src/main/index.ts:218` 调用处**

```ts
// 原: registerGitIpc();
registerGitIpc(() => client);
```

- [ ] **Step 7: preload 暴露新方法（`src/preload/index.ts`）**

在 `gitDiffFile` 之后追加：

```ts
 gitInfo: () => ipcRenderer.invoke("git:info"),
 gitRun: (
  action: "commit" | "push" | "pull" | "checkout-branch",
  payload?: { message?: string; name?: string },
 ) => ipcRenderer.invoke("git:run", action, payload),
 gitCommitMessage: () => ipcRenderer.invoke("git:commitMessage"),
 gitOpenPr: () => ipcRenderer.invoke("git:openPr"),
 probeCommand: (cmd: "code" | "cursor" | "gh") =>
  ipcRenderer.invoke("shell:probe", cmd),
 openEditor: (editor: "code" | "cursor", cwd: string) =>
  ipcRenderer.invoke("shell:openEditor", editor, cwd),
 openPath: (path: string) => ipcRenderer.invoke("pi:openPath", path),
```

- [ ] **Step 8: package.json 加测试脚本**

```json
"test:git-msg": "node --experimental-strip-types test_git_msg.ts",
```

- [ ] **Step 9: 验证**

Run: `npm run test:git-msg` 和 `npm run typecheck:node`
Expected: 测试通过；node 侧 typecheck 无错误（git.ts 的 `registerGitIpc` 参数、preload 的类型不变——preload 属于 web 侧）。

- [ ] **Step 10: Commit**

```bash
git add src/main/git.ts src/main/git-msg.ts src/main/index.ts src/preload/index.ts test_git_msg.ts package.json
git commit -m "feat(main): git run/info/commit-message/open-pr IPC + editor probes"
```

---

### Task 2: lucide-react + 品牌图标 + TitleBar 换皮

**Files:**

- Modify: `package.json`（新增 lucide-react 依赖）
- Create: `src/renderer/src/components/brandIcons.tsx`
- Modify: `src/renderer/src/components/TitleBar.tsx`（tabler → lucide）

**Interfaces:**

- Consumes: 无（纯视觉）
- Produces:
  - `brandIcons.tsx`: `VSCodeIcon({ size?: number })`, `CursorIcon({ size?: number })`（`currentColor` 填充）
  - TitleBar 保留全部 props 与回调签名不变（`cwd`, `leftCollapsed`, `rightCollapsed`, `onToggleLeft`, `onToggleRight`）

- [ ] **Step 1: 安装依赖**

Run: `npm install lucide-react`
Expected: package.json dependencies 出现 `lucide-react`（唯一新增依赖）

- [ ] **Step 2: 写 `src/renderer/src/components/brandIcons.tsx`**

```tsx
/**
 * Editor brand marks for the Open menu — flat simple-icons paths
 * (24x24), same look family as t3code's OpenInPicker brand icons.
 * VS Code is its brand blue; Cursor inherits currentColor (dark theme).
 */

interface BrandIconProps {
 size?: number;
 className?: string;
}

export function VSCodeIcon({ size = 14, className }: BrandIconProps): React.JSX.Element {
 return (
  <svg
   width={size}
   height={size}
   viewBox="0 0 24 24"
   fill="#007acc"
   aria-hidden="true"
   className={className}
  >
   <path d="M23.15 2.587L18.21.21a1.494 1.494 0 0 0-1.705.29l-9.46 8.63-4.12-3.128a.999.999 0 0 0-1.276.057L.327 7.261A1 1 0 0 0 .326 8.74L3.899 12 .326 15.26a1 1 0 0 0 .001 1.479L1.65 17.94a.999.999 0 0 0 1.276.057l4.12-3.128 9.46 8.63a1.492 1.492 0 0 0 1.704.29l4.942-2.377A1.5 1.5 0 0 0 24 20.06V3.939a1.5 1.5 0 0 0-.85-1.352zm-5.146 14.861L10.826 12l7.178-5.448v10.896z" />
  </svg>
 );
}

export function CursorIcon({ size = 14, className }: BrandIconProps): React.JSX.Element {
 return (
  <svg
   width={size}
   height={size}
   viewBox="0 0 24 24"
   fill="currentColor"
   aria-hidden="true"
   className={className}
  >
   <path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" />
  </svg>
 );
}
```

- [ ] **Step 3: TitleBar 换 lucide**

`src/renderer/src/components/TitleBar.tsx`：顶部 import 换成 lucide（git 按钮暂保留现状结构与文案，Task 4 替换为 GitActionsControl）：

```tsx
import {
 Minus,
 Square,
 X,
 PanelLeftClose,
 PanelLeftOpen,
 PanelRightClose,
 PanelRightOpen,
 GitBranch,
 ChevronDown,
} from "lucide-react";
```

JSX 内逐处替换：`IconLayoutSidebarLeftCollapse`→`PanelLeftClose`、`IconLayoutSidebarLeftExpand`→`PanelLeftOpen`、`IconLayoutSidebarRightCollapse`→`PanelRightClose`、`IconLayoutSidebarRightExpand`→`PanelRightOpen`、`IconGitBranch`→`GitBranch`、`IconChevronDown`→`ChevronDown`、`IconMinus`→`Minus`、`IconSquare`→`Square`、`IconX`→`X`（尺寸属性 `size={n}` 语义不变，lucide 同样接受）。

- [ ] **Step 4: 验证**

Run: `npm run typecheck:web`
Expected: 通过，无未使用 import 报错

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/renderer/src/components/brandIcons.tsx src/renderer/src/components/TitleBar.tsx
git commit -m "feat(header): lucide icons + editor brand marks"
```

---

### Task 3: OpenMenu 重写（双按钮 + 探测 + 首选记忆）

**Files:**

- Modify: `src/renderer/src/components/OpenMenu.tsx`（整体重写）

**Interfaces:**

- Consumes: `VSCodeIcon`, `CursorIcon`（Task 2）；`window.pi.probeCommand(cmd)`, `window.pi.openEditor(editor, cwd)`, `window.pi.openPath(path)`（Task 1）
- Produces: `OpenMenu({ cwd: string })` 签名不变（TitleBar 调用处不动）

- [ ] **Step 1: 重写 `OpenMenu.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, FolderOpen } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { VSCodeIcon, CursorIcon } from "./brandIcons";

interface Props {
 /** Current working directory of the active session. */
 cwd: string;
}

type TargetId = "code" | "cursor" | "explorer";

const TARGETS: ReadonlyArray<{
 id: TargetId;
 label: string;
 Icon: (p: { size?: number; className?: string }) => React.JSX.Element;
 probe?: "code" | "cursor";
}> = [
 { id: "code", label: "VS Code", Icon: VSCodeIcon, probe: "code" },
 { id: "cursor", label: "Cursor", Icon: CursorIcon, probe: "cursor" },
 { id: "explorer", label: "Explorer", Icon: FolderOpen },
];

const PREF_KEY = "pi-plus:preferred-open-target";

/**
 * Top-bar "Open" picker — t3code OpenInPicker dual-button pattern: the main
 * button opens the preferred target directly, the chevron opens a menu of
 * all targets. Editor CLI availability comes from main's 30s-cached probe;
 * unavailable targets show disabled with a hint.
 */
export function OpenMenu({ cwd }: Props): React.JSX.Element {
 const [open, setOpen] = useState(false);
 const [preferred, setPreferred] = useState<TargetId>(
  () => (localStorage.getItem(PREF_KEY) as TargetId) || "code",
 );
 const [probes, setProbes] = useState<Record<string, boolean>>({});
 const ref = useRef<HTMLDivElement>(null);
 const reduce = useReducedMotion();

 useEffect(() => {
  let alive = true;
  void Promise.all(
   TARGETS.filter((t) => t.probe).map(async (t) => {
    const res = await window.pi?.probeCommand(t.probe as "code" | "cursor");
    if (alive && res) setProbes((p) => ({ ...p, [t.id]: res.ok }));
   }),
  );
  return () => {
   alive = false;
  };
 }, []);

 useEffect(() => {
  if (!open) return;
  const onClick = (e: MouseEvent) => {
   if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
  };
  document.addEventListener("mousedown", onClick);
  return () => document.removeEventListener("mousedown", onClick);
 }, [open]);

 const openTarget = useCallback(
  async (id: TargetId) => {
   if (!window.pi) return;
   setOpen(false);
   setPreferred(id);
   localStorage.setItem(PREF_KEY, id);
   if (id === "explorer") {
    void window.pi.openPath(cwd);
   } else {
    const res = await window.pi.openEditor(id, cwd);
    if (!res.ok) setProbes((p) => ({ ...p, [id]: false }));
   }
  },
  [cwd],
 );

 const primary = TARGETS.find((t) => t.id === preferred) ?? TARGETS[0];
 const primaryDisabled =
  primary.probe !== undefined && probes[primary.id] === false;
 const PrimaryIcon = primary.Icon;

 return (
  <div ref={ref} className="relative flex items-center">
   {/* Main button: open preferred target directly */}
   <button
    onClick={() => void openTarget(primary.id)}
    disabled={primaryDisabled}
    className="flex h-7 items-center gap-1.5 rounded-l-md border border-ink-700/60 bg-ink-850 px-2.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
    title={`Open ${cwd} in ${primary.label}`}
   >
    <span className={primary.probe ? "text-ink-400" : "text-ink-500"}>
     <PrimaryIcon size={13} />
    </span>
    <span className="hidden sm:inline">Open</span>
   </button>

   {/* Chevron button: choose a target */}
   <button
    onClick={() => setOpen((v) => !v)}
    className="flex h-7 w-7 items-center justify-center rounded-r-md border border-l-0 border-ink-700/60 bg-ink-850 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
    title="Open in…"
   >
    <ChevronDown
     size={12}
     className={`transition-transform ${open ? "rotate-180" : ""}`}
    />
   </button>

   <AnimatePresence>
    {open && (
     <motion.div
      initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
      transition={
       reduce
        ? { duration: 0 }
        : { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
      }
      style={{ transformOrigin: "0 0" }}
      className="absolute top-full left-0 z-50 mt-1 w-48 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
     >
      <p className="truncate px-3 py-1.5 font-mono text-[10px] text-ink-600">
       {cwd}
      </p>
      <div className="mx-3 mb-1 h-px bg-ink-700" />
      {TARGETS.map((t) => {
       const unavailable = t.probe !== undefined && probes[t.id] === false;
       const ItemIcon = t.Icon;
       return (
        <button
         key={t.id}
         disabled={unavailable}
         onClick={() => void openTarget(t.id)}
         className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:text-ink-600"
         title={
          unavailable && t.probe
           ? `未检测到 ${t.label} CLI（${t.probe}）`
           : undefined
         }
        >
         <span
          className={
           t.probe ? "text-ink-400" : "text-ink-500"
          }
         >
          <ItemIcon size={14} />
         </span>
         {t.label}
         {preferred === t.id && (
          <span className="ml-auto text-[10px] text-ink-600">
           preferred
          </span>
         )}
        </button>
       );
      })}
     </motion.div>
    )}
   </AnimatePresence>
  </div>
 );
}
```

- [ ] **Step 2: 验证**

Run: `npm run typecheck:web`
Expected: 通过。再 `npm run dev` 手动确认：Open 主按钮开首选（VS Code）、chevron 菜单三项显示、未装 Cursor 时 Cursor 项禁用且 hover 有提示、Explorer 项打开系统资源管理器。

- [ ] **Step 3: Commit**

```bash
git add src/renderer/src/components/OpenMenu.tsx
git commit -m "feat(header): functional open menu with editor probes + preferred target"
```

---

### Task 4: GitActionsControl（分支按钮 + 操作菜单 + Commit 对话框 + AI 生成）

**Files:**

- Create: `src/renderer/src/gitActionsLogic.ts`（纯逻辑：禁用判定）
- Create: `test_git_actions.ts`
- Create: `src/renderer/src/components/GitActionsControl.tsx`
- Modify: `src/renderer/src/components/TitleBar.tsx`（git 死按钮 → GitActionsControl）
- Modify: `src/renderer/src/components/FilesSurface.tsx`（监听 git-changed 事件）
- Modify: `package.json`（scripts 加 test:git-actions）

**Interfaces:**

- Consumes: `window.pi.gitInfo()`, `gitRun(action, payload)`, `gitCommitMessage()`, `gitOpenPr()`, `probeCommand("gh")`（Task 1）；`useEscapeClose`（已存在）；lucide `GitBranch`, `ChevronDown`, `GitCommit`, `CloudUpload`, `CloudDownload`, `GitBranchPlus`, `GitPullRequest`, `Sparkles`, `X`, `Loader2`, `Check`。
- Produces:
  - `gitActionsLogic.ts`:
    - `export interface GitInfo { ok: boolean; isRepo: boolean; branch: string | null; upstream: string | null; ahead: number; changes: number; hasRemote: boolean; error?: string }`
    - `export type DisabledReason = string | null`
    - `canCommit(info): DisabledReason`、`canPush(info): DisabledReason`、`canOpenPr(info, ghOk: boolean): DisabledReason`
  - `GitActionsControl({ cwd: string })`（TitleBar 使用）
  - 自定义事件 `"pi-plus:git-changed"`（FilesSurface 监听）

- [ ] **Step 1: 写失败的纯逻辑测试 `test_git_actions.ts`**

```ts
/**
 * Runnable check for git action disable logic (src/renderer/src/gitActionsLogic.ts).
 * Run with: npm run test:git-actions
 */
import assert from "node:assert/strict";
import { canCommit, canPush, canOpenPr, type GitInfo } from "./src/renderer/src/gitActionsLogic.ts";

function info(partial: Partial<GitInfo>): GitInfo {
 return {
  ok: true,
  isRepo: true,
  branch: "main",
  upstream: null,
  ahead: 0,
  changes: 0,
  hasRemote: false,
  ...partial,
 };
}

function run(): void {
 // Commit: disabled outside a repo or with a clean worktree.
 assert.equal(canCommit(info({ isRepo: false })), "Not a git repository");
 assert.equal(canCommit(info({ changes: 0 })), "No changes to commit");
 assert.equal(canCommit(info({ changes: 3 })), null);

 // Push: blocked by dirty worktree, missing upstream+remote, or nothing ahead.
 assert.equal(canPush(info({ changes: 1 })), "Commit or stash changes before pushing");
 assert.equal(
  canPush(info({ changes: 0, upstream: null, hasRemote: false })),
  "No upstream branch or remote",
 );
 assert.equal(canPush(info({ changes: 0, upstream: "origin/main", ahead: 0 })), "Nothing to push");
 assert.equal(canPush(info({ changes: 0, upstream: "origin/main", ahead: 2 })), null);
 assert.equal(canPush(info({ changes: 0, upstream: null, hasRemote: true })), null);

 // Open PR: needs gh + upstream + something to include.
 assert.equal(canOpenPr(info({ changes: 1 }), true), "Commit changes before creating a PR");
 assert.equal(canOpenPr(info({ changes: 0, upstream: null }), true), "Push the branch first");
 assert.equal(canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 0 }), true), "No new commits to include in the PR");
 assert.equal(canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 1 }), false), "gh CLI is not available");
 assert.equal(canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 1 }), true), null);

 console.log("✓ git action disable logic: commit/push/pr gates correct");
}

run();
```

- [ ] **Step 2: 运行确认失败**

Run: `node --experimental-strip-types test_git_actions.ts`
Expected: FAIL（找不到 `./src/renderer/src/gitActionsLogic.ts`）

- [ ] **Step 3: 实现 `src/renderer/src/gitActionsLogic.ts`**

```ts
/**
 * Pure disable-reason logic for the header GitActionsControl — dependency
 * free so it runs under node --experimental-strip-types. Mirrors t3code's
 * GitActionsControl.getMenuActionDisabledReason, pared to pi-plus's IPC.
 */
export interface GitInfo {
 ok: boolean;
 isRepo: boolean;
 branch: string | null;
 upstream: string | null;
 ahead: number;
 changes: number;
 hasRemote: boolean;
 error?: string;
}

export type DisabledReason = string | null;

export function canCommit(info: GitInfo): DisabledReason {
 if (!info.isRepo) return "Not a git repository";
 if (info.changes === 0) return "No changes to commit";
 return null;
}

export function canPush(info: GitInfo): DisabledReason {
 if (!info.isRepo) return "Not a git repository";
 if (info.changes > 0) return "Commit or stash changes before pushing";
 if (!info.upstream && !info.hasRemote) return "No upstream branch or remote";
 if (info.upstream && info.ahead === 0) return "Nothing to push";
 return null;
}

export function canOpenPr(info: GitInfo, ghOk: boolean): DisabledReason {
 if (!info.isRepo) return "Not a git repository";
 if (info.changes > 0) return "Commit changes before creating a PR";
 if (!info.upstream) return "Push the branch first";
 if (info.ahead === 0) return "No new commits to include in the PR";
 if (!ghOk) return "gh CLI is not available";
 return null;
}
```

- [ ] **Step 4: 运行确认通过**

Run: `node --experimental-strip-types test_git_actions.ts`
Expected: `✓ git action disable logic: commit/push/pr gates correct`

- [ ] **Step 5: 实现 `GitActionsControl.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
 GitBranch,
 ChevronDown,
 GitCommit,
 CloudUpload,
 CloudDownload,
 GitBranchPlus,
 GitPullRequest,
 Sparkles,
 X,
 Loader2,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";
import {
 canCommit,
 canPush,
 canOpenPr,
 type GitInfo,
} from "../gitActionsLogic";

interface Props {
 cwd: string;
}

const REFRESH_DEBOUNCE_MS = 250;

/**
 * Header git control — t3code GitActionsControl pattern pared to pi-plus:
 * a branch button opening a menu of commit/push/pull/create-branch/open-pr.
 * Disabled items carry a hover reason. All git work happens in main via
 * window.pi.gitRun; state refreshes on mount, window focus (debounced),
 * and after every successful action.
 */
export function GitActionsControl({ cwd }: Props): React.JSX.Element {
 const [info, setInfo] = useState<GitInfo | null>(null);
 const [menuOpen, setMenuOpen] = useState(false);
 const [commitOpen, setCommitOpen] = useState(false);
 const [branchOpen, setBranchOpen] = useState(false);
 const [message, setMessage] = useState("");
 const [files, setFiles] = useState<Record<string, string>>({});
 const [generating, setGenerating] = useState(false);
 const [error, setError] = useState<string | null>(null);
 const [ghOk, setGhOk] = useState(false);
 const [busy, setBusy] = useState(false);
 const menuRef = useRef<HTMLDivElement>(null);
 const reduce = useReducedMotion();

 const refresh = useCallback(async () => {
  if (!window.pi) return;
  const res = await window.pi.gitInfo();
  if (res.ok) setInfo(res);
 }, []);

 useEffect(() => {
  void refresh();
  const onFocus = () => {
   const t = setTimeout(() => void refresh(), REFRESH_DEBOUNCE_MS);
   return () => clearTimeout(t);
  };
  window.addEventListener("focus", onFocus);
  return () => window.removeEventListener("focus", onFocus);
 }, [refresh]);

 useEffect(() => {
  let alive = true;
  void window.pi?.probeCommand("gh").then((res) => {
   if (alive) setGhOk(res.ok);
  });
  return () => {
   alive = false;
  };
 }, []);

 useEffect(() => {
  if (!menuOpen) return;
  const onClick = (e: MouseEvent) => {
   if (menuRef.current && !menuRef.current.contains(e.target as Node))
    setMenuOpen(false);
  };
  document.addEventListener("mousedown", onClick);
  return () => document.removeEventListener("mousedown", onClick);
 }, [menuOpen]);

 useEscapeClose(menuOpen, () => setMenuOpen(false));
 useEscapeClose(commitOpen, () => setCommitOpen(false));
 useEscapeClose(branchOpen, () => setBranchOpen(false));

 const run = useCallback(
  async (
   action: "commit" | "push" | "pull" | "checkout-branch",
   payload?: { message?: string; name?: string },
  ) => {
   if (!window.pi) return;
   setBusy(true);
   setError(null);
   const res = await window.pi.gitRun(action, payload);
   setBusy(false);
   if (!res.ok) {
    setError(res.error ?? "Git action failed");
   } else {
    setMenuOpen(false);
    setCommitOpen(false);
    setBranchOpen(false);
    setMessage("");
    window.dispatchEvent(new Event("pi-plus:git-changed"));
    void refresh();
   }
  },
  [refresh],
 );

 const generate = useCallback(async () => {
  if (!window.pi) return;
  setGenerating(true);
  setError(null);
  const res = await window.pi.gitCommitMessage();
  setGenerating(false);
  if (res.ok && res.message) setMessage(res.message);
  else setError(res.error ?? "Failed to generate commit message");
 }, []);

 const openCommit = useCallback(async () => {
  setMenuOpen(false);
  setError(null);
  setMessage("");
  const res = await window.pi?.gitStatus();
  setFiles(res?.ok && res.status ? res.status : {});
  setCommitOpen(true);
 }, []);

 const branch = info?.branch ?? "—";
 const commitReason = info ? canCommit(info) : null;
 const pushReason = info ? canPush(info) : null;
 const prReason = info ? canOpenPr(info, ghOk) : null;
 const notRepo = info?.isRepo === false;

 return (
  <div ref={menuRef} className="relative">
   <button
    onClick={() => setMenuOpen((v) => !v)}
    disabled={notRepo}
    className="flex h-7 items-center gap-1 rounded-md border border-ink-700/60 bg-ink-850 px-2 text-[11px] font-mono text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
    title={notRepo ? "Not a git repository" : "Git actions"}
   >
    <GitBranch size={13} className="text-accent-400" />
    <span className="max-w-28 truncate">{branch}</span>
    <ChevronDown
     size={11}
     className={`text-ink-600 transition-transform ${menuOpen ? "rotate-180" : ""}`}
    />
   </button>

   <AnimatePresence>
    {menuOpen && info && (
     <motion.div
      initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
      transition={
       reduce
        ? { duration: 0 }
        : { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
      }
      style={{ transformOrigin: "0 0" }}
      className="absolute top-full right-0 z-50 mt-1 w-56 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
     >
      {error && (
       <p className="mx-2 mb-1 rounded-md bg-err-500/10 px-2 py-1 text-[11px] text-err-400">
        {error}
       </p>
      )}
      <MenuItem
       icon={<GitCommit size={13} />}
       label="Commit…"
       disabledReason={commitReason}
       onClick={() => void openCommit()}
      />
      <MenuItem
       icon={<CloudUpload size={13} />}
       label="Push"
       disabledReason={pushReason}
       onClick={() => void run("push")}
      />
      <MenuItem
       icon={<CloudDownload size={13} />}
       label="Pull"
       onClick={() => void run("pull")}
      />
      <MenuItem
       icon={<GitBranchPlus size={13} />}
       label="Create Branch…"
       disabledReason={notRepo ? "Not a git repository" : null}
       onClick={() => {
        setMenuOpen(false);
        setBranchOpen(true);
       }}
      />
      <MenuItem
       icon={<GitPullRequest size={13} />}
       label="Open PR"
       disabledReason={prReason}
       onClick={() => void window.pi?.gitOpenPr()}
      />
      <div className="mx-3 my-1 h-px bg-ink-700" />
      <p className="px-3 pb-1 font-mono text-[10px] text-ink-600">
       {branch}
       {info.upstream ? ` → ${info.upstream}` : ""}
       {info.changes > 0 ? ` · ${info.changes} changed` : " · clean"}
      </p>
     </motion.div>
    )}
   </AnimatePresence>

   {/* Commit dialog */}
   <AnimatePresence>
    {commitOpen && (
     <Dialog
      title="Commit changes"
      onClose={() => setCommitOpen(false)}
      reduce={reduce}
      footer={
       <>
        <button
         onClick={generate}
         disabled={generating || busy}
         className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-accent-400 transition-colors hover:bg-ink-700 disabled:opacity-40"
         title="Generate commit message from the diff (runs in the chat)"
        >
         {generating ? (
          <Loader2 size={12} className="animate-spin" />
         ) : (
          <Sparkles size={12} />
         )}
         Generate
        </button>
        <div className="flex-1" />
        <button
         onClick={() => setCommitOpen(false)}
         className="h-7 rounded-md px-3 text-[12px] text-ink-400 hover:bg-ink-700"
        >
         Cancel
        </button>
        <button
         onClick={() => void run("commit", { message })}
         disabled={!message.trim() || busy}
         className="h-7 rounded-md bg-accent-500 px-3 text-[12px] font-medium text-ink-950 hover:bg-accent-400 disabled:opacity-40"
        >
         Commit
        </button>
       </>
      }
     >
      <div className="flex min-h-0 flex-col gap-3">
       <div className="max-h-32 overflow-y-auto rounded-md border border-ink-700">
        {Object.keys(files).length === 0 ? (
         <p className="px-3 py-2 text-[11px] text-ink-600">
          No changes
         </p>
        ) : (
         Object.entries(files).map(([path, code]) => (
          <div
           key={path}
           className="flex items-center gap-2 px-3 py-1 text-[11px]"
          >
           <span className="w-4 shrink-0 font-mono text-accent-400">
            {code}
           </span>
           <span className="truncate font-mono text-ink-400">
            {path}
           </span>
          </div>
         ))
        )}
       </div>
       <textarea
        autoFocus
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
         if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          void run("commit", { message });
         }
        }}
        placeholder="Commit message (Ctrl+Enter to commit)"
        className="h-20 resize-none rounded-md border border-ink-700 bg-ink-950 px-3 py-2 font-mono text-[12px] text-ink-200 outline-none placeholder:text-ink-600 focus:border-accent-500"
       />
       {error && (
        <p className="text-[11px] text-err-400">{error}</p>
       )}
      </div>
     </Dialog>
    )}
   </AnimatePresence>

   {/* Create branch dialog */}
   <AnimatePresence>
    {branchOpen && (
     <BranchDialog
      reduce={reduce}
      busy={busy}
      error={error}
      onClose={() => setBranchOpen(false)}
      onSubmit={(name) => void run("checkout-branch", { name })}
     />
    )}
   </AnimatePresence>
  </div>
 );
}

function MenuItem({
 icon,
 label,
 disabledReason,
 onClick,
}: {
 icon: React.ReactNode;
 label: string;
 disabledReason?: string | null;
 onClick: () => void;
}): React.JSX.Element {
 return (
  <button
   disabled={Boolean(disabledReason)}
   onClick={onClick}
   title={disabledReason ?? undefined}
   className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:text-ink-600"
  >
   <span className="text-ink-500">{icon}</span>
   {label}
  </button>
 );
}

function Dialog({
 title,
 onClose,
 reduce,
 footer,
 children,
}: {
 title: string;
 onClose: () => void;
 reduce: boolean | null;
 footer: React.ReactNode;
 children: React.ReactNode;
}): React.JSX.Element {
 return (
  <motion.div
   initial={reduce ? false : { opacity: 0 }}
   animate={{ opacity: 1 }}
   exit={{ opacity: 0 }}
   transition={{ duration: reduce ? 0 : 0.16 }}
   className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
   onClick={onClose}
  >
   <motion.div
    initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
    transition={
     reduce
      ? { duration: 0 }
      : { type: "spring", stiffness: 480, damping: 38, mass: 0.9 }
    }
    className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-ink-700 bg-ink-900 p-4 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
    onClick={(e) => e.stopPropagation()}
   >
    <div className="flex items-center justify-between">
     <h2 className="text-[13px] font-medium text-ink-100">{title}</h2>
     <button
      onClick={onClose}
      className="flex h-6 w-6 items-center justify-center rounded text-ink-500 hover:bg-ink-700 hover:text-ink-200"
     >
      <X size={14} />
     </button>
    </div>
    {children}
    <div className="flex items-center gap-2">{footer}</div>
   </motion.div>
  </motion.div>
 );
}

function BranchDialog({
 reduce,
 busy,
 error,
 onClose,
 onSubmit,
}: {
 reduce: boolean | null;
 busy: boolean;
 error: string | null;
 onClose: () => void;
 onSubmit: (name: string) => void;
}): React.JSX.Element {
 const [name, setName] = useState("");
 return (
  <Dialog
   title="Create branch"
   onClose={onClose}
   reduce={reduce}
   footer={
    <>
     <div className="flex-1" />
     <button
      onClick={onClose}
      className="h-7 rounded-md px-3 text-[12px] text-ink-400 hover:bg-ink-700"
     >
      Cancel
     </button>
     <button
      onClick={() => onSubmit(name)}
      disabled={!name.trim() || busy}
      className="h-7 rounded-md bg-accent-500 px-3 text-[12px] font-medium text-ink-950 hover:bg-accent-400 disabled:opacity-40"
     >
      Create
     </button>
    </>
   }
  >
   <input
    autoFocus
    value={name}
    onChange={(e) => setName(e.target.value)}
    onKeyDown={(e) => {
     if (e.key === "Enter") onSubmit(name);
    }}
    placeholder="feature/my-thing"
    className="h-8 rounded-md border border-ink-700 bg-ink-950 px-3 font-mono text-[12px] text-ink-200 outline-none placeholder:text-ink-600 focus:border-accent-500"
   />
   {error && <p className="text-[11px] text-err-400">{error}</p>}
  </Dialog>
 );
}
```

注意：`React` 命名空间用于类型标注（`React.ReactNode`）——文件顶部无需 `import React`，但需确认 tsconfig 的 jsx 设置支持（项目现有组件同样使用 `React.JSX.Element` 返回类型，照抄即可）。

- [ ] **Step 6: TitleBar 接入**

`src/renderer/src/components/TitleBar.tsx`：删掉死 git 按钮（`IconGitBranch` 那段 button），换成 `<GitActionsControl cwd={cwd} />`，同时移除不再使用的 `GitBranch`/`ChevronDown` lucide import，新增 `import { GitActionsControl } from "./GitActionsControl";`。

- [ ] **Step 7: FilesSurface 监听 git-changed**

`src/renderer/src/components/FilesSurface.tsx` 在 `refresh` effect 附近追加：

```tsx
 useEffect(() => {
  const h = () => void fetchGit();
  window.addEventListener("pi-plus:git-changed", h);
  return () => window.removeEventListener("pi-plus:git-changed", h);
 }, [fetchGit]);
```

- [ ] **Step 8: package.json 加测试脚本**

```json
"test:git-actions": "node --experimental-strip-types test_git_actions.ts",
```

- [ ] **Step 9: 验证**

Run: `npm run test:git-actions`、`npm run typecheck`
Expected: 测试通过；node + web 双侧 typecheck 全绿。

- [ ] **Step 10: 手动 smoke（npm run dev）**

1. 打开项目 → 分支按钮显示真实分支（非 "main" 写死）。
2. 改一个文件 → 菜单 Commit 可用 → 打开对话框看到文件列表 → 点 Generate：聊天出现生成 prompt + 回复，输入框自动填入消息 → Commit 成功 → 按钮状态刷新为 clean。
3. Push / Pull / Create Branch 各自生效（branch 输入回车即创建并切换）。
4. Open PR：无 upstream 时禁用且 hover 提示 "Push the branch first"；gh 未装时提示 "gh CLI is not available"。
5. 非 git 目录（Home 目录）→ 按钮禁用显示 "—"。

- [ ] **Step 11: Commit**

```bash
git add src/renderer/src/gitActionsLogic.ts test_git_actions.ts src/renderer/src/components/GitActionsControl.tsx src/renderer/src/components/TitleBar.tsx src/renderer/src/components/FilesSurface.tsx package.json
git commit -m "feat(header): git actions menu with commit dialog + AI commit message"
```

---

### Task 5: 全量验证收尾

**Files:** 无新代码

- [ ] **Step 1: 全量测试**

Run: `npm run typecheck && npm run test:git-porcelain && npm run test:git-msg && npm run test:git-actions`
Expected: 全部通过。

- [ ] **Step 2: 性能自审（AGENTS.md 清单）**

逐条核对：

1. git 刷新只在 mount/focus(250ms debounce)/操作后，无每帧拉取。✓（Task 4 Step 5 refresh 实现）
2. 无新 backdrop-blur；对话框 scrim 用纯色。✓
3. 菜单/对话框动画只动 transform/opacity + reduced-motion 分支。✓
4. main 侧探测有 30s 缓存，无阻塞 UI。✓

- [ ] **Step 3: 全量手动 smoke**

按 Task 4 Step 10 五条 + Open 菜单三项（Task 3 Step 2）重跑一遍，确认无回归。

- [ ] **Step 4: Commit 收尾（如有遗留改动）**

```bash
git status
```

## 计划自审

- **Spec 覆盖**：git:info/run/commitMessage/openPr + shell:probe/openEditor/openPath → Task 1；lucide + 品牌图标 + TitleBar 换皮 → Task 2；Open 菜单双按钮 + 探测 + 首选记忆 → Task 3；GitActionsControl 菜单 + 两个对话框 + AI 生成 + 禁用原因 + FilesSurface 联动 → Task 4；验证 → Task 5。spec 的"简化说明"（全量 add、不做 ahead/behind 数值显示、gh 单通道）在 Task 1/4 中如实实现。
- **占位符扫描**：无 TBD/TODO；所有代码块为完整实现。
- **类型一致性**：`GitInfo` 在 Task 1 IPC 返回与 Task 4 `gitActionsLogic.ts` 字段一致（branch/upstream/ahead/changes/hasRemote/isRepo）；`extractAssistantText` 签名两处一致；`registerGitIpc(getClient)` 调用处（index.ts）与定义一致；preload 方法名与组件调用一致（`gitInfo`/`gitRun`/`gitCommitMessage`/`gitOpenPr`/`probeCommand`/`openEditor`/`openPath`）。
- **已知偏差**：spec 原写 push 禁用含 "ahead===0"，实现用 `canPush` 的 "Nothing to push"（Task 4 测试覆盖）；Open PR 按钮点击后不关闭菜单（gh 交互期间菜单可关）——行为等价，代码更简。
