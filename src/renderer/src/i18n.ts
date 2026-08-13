/**
 * Minimal i18n — module-level singleton + t().
 *
 * App owns `lang` as React state. When it changes, setLang() updates this
 * module singleton and the whole tree re-renders (lang is state). Components
 * import `t()` and call it during render — no context, no prop drilling.
 *
 * Keys not in the dictionary fall through to the key itself (useful for
 * dynamic strings). Missing translations fall back to English.
 */

export type Lang = "en" | "zh";

let currentLang: Lang = "en";

export const LANGS: { id: Lang; label: string }[] = [
	{ id: "en", label: "English" },
	{ id: "zh", label: "中文" },
];

export function setLang(l: Lang): void {
	currentLang = l;
}

export function getLang(): Lang {
	return currentLang;
}

/** Dictionary: { key: { en, zh } } */
const D: Record<string, { en: string; zh: string }> = {
	// ── Right panel surfaces ──
	browser: { en: "Browser", zh: "浏览器" },
	terminal: { en: "Terminal", zh: "终端" },
	files: { en: "Files", zh: "文件" },
	diff: { en: "Diff", zh: "差异" },
	agents: { en: "Agents", zh: "代理" },
	branches: { en: "Branches", zh: "分支" },
	panel: { en: "Panel", zh: "面板" },

	// ── Surface descriptions (placeholder bars) ──
	files_desc: {
		en: "Browse project files the agent touched",
		zh: "浏览代理修改的项目文件",
	},
	diff_desc: {
		en: "Review code changes from the latest turn",
		zh: "查看最新轮次的代码变更",
	},
	agents_desc: {
		en: "Monitor subagents and parallel work",
		zh: "监控子代理和并行任务",
	},
	browser_desc: {
		en: "Preview the app the agent is building",
		zh: "预览代理正在构建的应用",
	},
	terminal_desc: {
		en: "Run and inspect shell commands",
		zh: "运行和查看 Shell 命令",
	},
	branches_desc: {
		en: "Browse the session branch tree, clone or fork",
		zh: "浏览会话分支树，克隆或派生",
	},
	surfaces: { en: "Surfaces", zh: "面板" },
	add: { en: "Add", zh: "添加" },

	// ── Settings sections ──
	settings: { en: "Settings", zh: "设置" },
	search_settings: { en: "Search settings…", zh: "搜索设置…" },
	general: { en: "General", zh: "通用" },
	appearance: { en: "Appearance", zh: "外观" },
	"source-control": { en: "Source Control", zh: "版本控制" },
	connections: { en: "Connections", zh: "连接" },
	keybindings: { en: "Keybindings", zh: "快捷键" },
	about: { en: "About", zh: "关于" },
	providers: { en: "Providers", zh: "供应商" },

	// ── Settings labels ──
	language: { en: "Language", zh: "语言" },
	language_desc: { en: "Interface language", zh: "界面语言" },
	theme: { en: "Theme", zh: "主题" },
	theme_desc: { en: "Color scheme for the app", zh: "应用配色方案" },
	typography: { en: "Typography", zh: "字体排版" },
	interface_font: { en: "Interface font", zh: "界面字体" },
	interface_font_desc: {
		en: "Font for labels, body text, and the rest of the UI",
		zh: "标签、正文及界面其余部分的字体",
	},
	code_font: { en: "Code font", zh: "代码字体" },
	code_font_desc: {
		en: "Monospace font for code blocks and the terminal",
		zh: "代码块与终端的等宽字体",
	},
	message_density: { en: "Message density", zh: "消息密度" },
	message_density_desc: {
		en: "How much tool detail to show by default",
		zh: "默认显示的工具详情量",
	},
	working_indicator: { en: "Working indicator", zh: "工作指示器" },
	working_indicator_desc: {
		en: "Animated status while the agent works",
		zh: "代理工作时的动画状态",
	},
	show_thinking: { en: "Show thinking blocks", zh: "显示思考块" },
	show_thinking_desc: {
		en: "Display the agent's reasoning as collapsible sections",
		zh: "将代理推理显示为可折叠区域",
	},
	default_model: { en: "Default model", zh: "默认模型" },
	default_model_desc: {
		en: "Used when starting a new session",
		zh: "新建会话时使用",
	},
	auto_compaction: { en: "Auto-compaction", zh: "自动压缩" },
	auto_compaction_desc: {
		en: "Summarize old context when the window fills",
		zh: "窗口填满时自动摘要旧上下文",
	},
	auto_retry: { en: "Auto-retry", zh: "自动重试" },
	auto_retry_desc: {
		en: "Retry failed turns automatically",
		zh: "自动重试失败的轮次",
	},
	working_directory: { en: "Working directory", zh: "工作目录" },
	working_directory_desc: {
		en: "Where the agent runs commands",
		zh: "代理执行命令的位置",
	},
	launch_on_startup: { en: "Launch on startup", zh: "启动时运行" },
	launch_on_startup_desc: {
		en: "Start the pi engine when the app opens",
		zh: "打开应用时启动 pi 引擎",
	},
	default_branch: { en: "Default branch", zh: "默认分支" },
	default_branch_desc: {
		en: "Branches the agent creates work from",
		zh: "代理创建工作所用的分支",
	},
	show_diffs_inline: { en: "Show diffs inline", zh: "内联显示差异" },
	show_diffs_inline_desc: {
		en: "Render file changes in the message stream",
		zh: "在消息流中渲染文件更改",
	},
	wrap_long_lines: { en: "Wrap long lines", zh: "自动换行" },
	wrap_long_lines_desc: {
		en: "Soft-wrap long diff lines instead of horizontal scroll",
		zh: "软换行长行而非水平滚动",
	},
	diff_view_mode: { en: "Diff view mode", zh: "差异视图模式" },
	diff_view_mode_desc: { en: "Unified or split layout", zh: "合并或分栏布局" },
	unified: { en: "Unified", zh: "合并" },
	split: { en: "Split", zh: "分栏" },
	remote_connections: { en: "Remote connections", zh: "远程连接" },
	remote_connections_desc: {
		en: "SSH / remote agent servers",
		zh: "SSH / 远程代理服务器",
	},
	no_connections: { en: "none configured", zh: "未配置" },
	session_storage: { en: "Session storage", zh: "会话存储" },
	session_storage_desc: {
		en: "JSONL files under ~/.pi/agent/sessions",
		zh: "位于 ~/.pi/agent/sessions 的 JSONL 文件",
	},
	auto_title: { en: "Auto-title sessions", zh: "自动命名会话" },
	auto_title_desc: {
		en: "Generate a title from the first prompt",
		zh: "从首个提示生成标题",
	},
	open_folder: { en: "Open folder", zh: "打开文件夹" },
	restore_defaults: { en: "Restore defaults", zh: "恢复默认" },

	// ── Composer ──
	composer_placeholder: {
		en: "Ask anything, @tag files, / for commands",
		zh: "随便问，@标记文件，/ 调出命令",
	},
	send: { en: "Send", zh: "发送" },

	// ── Misc ──
	new_session: { en: "New session", zh: "新建会话" },
	no_results: { en: "No results for", zh: "无结果：" },
	add_surface: { en: "Add surface", zh: "添加面板" },
	close: { en: "Close", zh: "关闭" },
	back: { en: "← Back", zh: "← 返回" },
	changed_files: { en: "Changed Files", zh: "已更改文件" },
	no_changed: { en: "No changed files", zh: "无更改文件" },
	enter_url: { en: "Enter URL or search…", zh: "输入网址或搜索…" },
	providers_auth_desc: {
		en: "Whether each provider has credentials configured (pi auth check). The full /login flow is only available in the pi TUI.",
		zh: "各 provider 是否已配置凭证(只读检测)。完整 /login 流程仅在 pi TUI 中可用。",
	},
	refresh: { en: "Refresh", zh: "刷新" },
	providers_empty: {
		en: "No providers loaded yet.",
		zh: "尚未检测到 provider。",
	},
	connected: { en: "ready", zh: "已就绪" },
	not_configured: { en: "not configured", zh: "未配置" },
};

/** Translate a key. Falls back to English, then to the key itself. */
export function t(key: string): string {
	const entry = D[key];
	if (!entry) return key;
	return entry[currentLang] ?? entry.en;
}
