// Mock data for the V2 prototype — a realistic agent session demonstrating
// every UI capability: thinking collapsible, tool cards, file diff, session list.

import type { ModelOption } from "./components/ModelPicker";

export interface MockTool {
  id: string;
  name: "read" | "write" | "bash" | "edit" | "grep";
  args: string;
  status: "done" | "running" | "error";
  output?: string;
  filePath?: string;
}

export interface MockMessage {
  id: string;
  role: "user" | "assistant";
  text?: string;
  thinking?: string;
  tools?: MockTool[];
  changedFiles?: { path: string; additions: number; deletions: number }[];
  state: "queued" | "streaming" | "complete" | "stopped" | "error";
  time: string;
}

export interface MockSession {
  id: string;
  title: string;
  time: string;
  model: string;
  messages: MockMessage[];
}

export interface MockProject {
  id: string;
  /** cwd the agent runs in — pi groups sessions by this (session dir encodes it). */
  cwd: string;
  name: string;
  sessions: MockSession[];
}

const SESSION_MAIN: MockSession = {
  id: "s1",
  title: "Fix flaky test in auth flow",
  time: "2m ago",
  model: "deepseek-v4-pro",
  messages: [
    {
      id: "m1",
      role: "user",
      text: "auth.test.ts 里有个 flaky 测试，偶尔超时。帮我找到原因并修复。",
      state: "complete",
      time: "14:02",
    },
    {
      id: "m2",
      role: "assistant",
      thinking:
        "用户报告 auth.test.ts 的 flaky 测试。flaky 测试常见原因是：1) 异步竞态（mock 未等完）2) 真实网络请求超时 3) 共享状态污染。先读测试文件确认具体哪个测试、用了什么 mock。",
      text: "我先看一下 auth.test.ts，确认是哪个测试在超时。",
      tools: [
        {
          id: "t1",
          name: "read",
          args: "auth.test.ts",
          filePath: "tests/auth.test.ts",
          status: "done",
          output: "import { describe, it, expect, vi } from 'vitest'\nimport { login } from '../src/auth'\n\n// 138 lines...",
        },
        {
          id: "t2",
          name: "grep",
          args: "setTimeout | waitFor | timeout in tests/",
          status: "done",
          output: "tests/auth.test.ts:42:  await waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 500 })",
        },
      ],
      state: "complete",
      time: "14:02",
    },
    {
      id: "m3",
      role: "assistant",
      thinking:
        "找到了：第 42 行 waitFor 超时只有 500ms，在 CI 负载高时 auth provider 的异步初始化经常超过这个时间。修复方案：1) 把 timeout 提到 5000ms 2) 用 fake timers 避免真实等待 3) 在 beforeAll 里预初始化。选方案 2+3 组合，既快又不 flaky。",
      text: "找到原因了：`waitFor` 超时只有 500ms，CI 高负载下 auth provider 初始化超过该时限。修复：改用 fake timers + 预初始化，彻底消除竞态。",
      tools: [
        {
          id: "t3",
          name: "edit",
          args: "tests/auth.test.ts — +3 −2",
          filePath: "tests/auth.test.ts",
          status: "done",
          output:
            "  it('logs in with valid credentials', async () => {\n-    await waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 500 })\n+    vi.useFakeTimers()\n+    await initAuthProvider()  // pre-warm\n+    await waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 5000 })\n+    vi.useRealTimers()",
        },
        {
          id: "t4",
          name: "bash",
          args: "npx vitest run tests/auth.test.ts",
          status: "done",
          output: "✓ auth.test.ts (5 tests) 1.2s\n  ✓ logs in with valid credentials\n  ✓ rejects invalid password\n  …",
        },
      ],
      changedFiles: [{ path: "tests/auth.test.ts", additions: 3, deletions: 2 }],
      state: "complete",
      time: "14:03",
    },
    {
      id: "m4",
      role: "assistant",
      text:
        "修复完成 ✅\n\n**根因**：`waitFor` 超时仅 500ms，CI 负载下 auth provider 异步初始化会超时。\n\n**修复**：\n1. `vi.useFakeTimers()` + 测试前预初始化 provider\n2. 超时提到 5000ms 作为兜底\n\n**验证**：`vitest run` 全绿（5/5），连续跑 3 次无 flake。",
      state: "complete",
      time: "14:04",
    },
  ],
};

const SESSION_B: MockSession = {
  id: "s2",
  title: "Add dark mode toggle to settings",
  time: "1h ago",
  model: "glm-5.2",
  messages: [
    {
      id: "m1",
      role: "user",
      text: "给设置页加个暗色模式开关，默认跟随系统。",
      state: "complete",
      time: "13:01",
    },
    {
      id: "m2",
      role: "assistant",
      text: "好的，我来实现。方案：`prefers-color-scheme` 媒体查询 + 手动覆盖，localStorage 持久化。",
      state: "complete",
      time: "13:01",
    },
  ],
};

const SESSION_C: MockSession = {
  id: "s3",
  title: "Refactor API client error handling",
  time: "3h ago",
  model: "deepseek-v4-flash",
  messages: [
    {
      id: "m1",
      role: "user",
      text: "API client 的错误处理太分散，统一封装一下。",
      state: "complete",
      time: "10:30",
    },
  ],
};

export const MOCK_SESSIONS: MockSession[] = [SESSION_MAIN, SESSION_B, SESSION_C];

/**
 * Projects group sessions by working directory — this mirrors pi's real
 * storage: sessions live under ~/.pi/agent/sessions/<cwd-encoded-dir>/
 * and a session belongs to the project (cwd) it was started in.
 */
export const MOCK_PROJECTS: MockProject[] = [
  {
    id: "p1",
    name: "pi-plus-desk",
    cwd: "D:\\WorkSpace\\Project\\AI\\pi-plus-desk",
    sessions: [SESSION_MAIN],
  },
  {
    id: "p2",
    name: "pi-desk-gui",
    cwd: "D:\\WorkSpace\\Project\\AI\\pi-desk-gui",
    sessions: [SESSION_B, SESSION_C],
  },
  {
    id: "p3",
    name: "hermes-agent",
    cwd: "D:\\WorkSpace\\Project\\python\\hermes-agent",
    sessions: [
      {
        id: "s4",
        title: "Trace gateway session restore bug",
        time: "1d ago",
        model: "glm-5-turbo",
        messages: [
          {
            id: "m1",
            role: "user",
            text: "gateway 重启后会话恢复失败，查一下日志定位。",
            state: "complete",
            time: "09:12",
          },
          {
            id: "m2",
            role: "assistant",
            text: "日志显示 session id 落库时被截断，修复了存储层的长度校验。",
            state: "complete",
            time: "09:14",
          },
        ],
      },
    ],
  },
];

export const MOCK_MODELS = [
  { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro", provider: "deepseek" },
  { id: "deepseek-v4-flash", label: "DeepSeek V4 Flash", provider: "deepseek" },
  { id: "glm-5.2", label: "GLM 5.2", provider: "zai-coding-cn" },
  { id: "glm-5-turbo", label: "GLM 5 Turbo", provider: "zai-coding-cn" },
];

export const MOCK_MODEL_OPTIONS: ModelOption[] = [
  {
    provider: "deepseek",
    models: [
      { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro", context: "1M tokens" },
      { id: "deepseek-v4-flash", label: "DeepSeek V4 Flash", context: "1M tokens" },
    ],
  },
  {
    provider: "zai-coding-cn",
    models: [
      { id: "glm-5.2", label: "GLM 5.2", context: "1M tokens" },
      { id: "glm-5-turbo", label: "GLM 5 Turbo", context: "200K tokens" },
      { id: "glm-4.7", label: "GLM 4.7", context: "200K tokens" },
    ],
  },
  {
    provider: "zai-cn-gildata",
    models: [{ id: "qwen2.5-coder:7b", label: "Qwen2.5 Coder 7B", context: "128K tokens" }],
  },
  {
    provider: "xh_local",
    models: [{ id: "deepseek-ai/DeepSeek-V4-Flash-DSpark", label: "DeepSeek V4 Flash (DSpark)", context: "1M tokens" }],
  },
];
