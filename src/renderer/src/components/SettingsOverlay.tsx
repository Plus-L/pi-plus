import { useState } from "react";
import {
	IconX,
	IconSettings,
	IconPalette,
	IconBrain,
	IconKeyboard,
	IconInfoCircle,
	IconPlugConnected,
	IconGitBranch,
	IconArchive,
	IconSearch,
} from "@tabler/icons-react";
import { useEscapeClose } from "./useEscapeClose";
import { THEMES, type ThemeId } from "../themes";
import { WORKING_STYLES, type WorkingStyleId } from "./WorkingIndicator";
import type { ModelInfo } from "./ModelPicker";

interface Props {
	onClose: () => void;
	cwd: string;
	theme: ThemeId;
	onThemeChange: (theme: ThemeId) => void;
	workingStyle: WorkingStyleId;
	onWorkingStyleChange: (style: WorkingStyleId) => void;
	models: ModelInfo[];
	currentModel: string;
	onSelectModel: (compositeId: string) => void;
	diffWrap: boolean;
	onDiffWrapChange: (wrap: boolean) => void;
}

type SectionId =
	| "general"
	| "appearance"
	| "models"
	| "providers"
	| "source-control"
	| "connections"
	| "archived"
	| "keybindings"
	| "about";

const SECTIONS: {
	id: SectionId;
	label: string;
	icon: React.JSX.Element;
	group: string;
	keywords: string;
}[] = [
	{
		id: "general",
		label: "General",
		icon: <IconSettings size={14} />,
		group: "App",
		keywords: "basic startup cwd directory",
	},
	{
		id: "appearance",
		label: "Appearance",
		icon: <IconPalette size={14} />,
		group: "App",
		keywords: "theme dark light density font",
	},
	{
		id: "models",
		label: "Models",
		icon: <IconBrain size={14} />,
		group: "App",
		keywords: "llm model default compaction retry",
	},
	{
		id: "providers",
		label: "Providers",
		icon: <IconPlugConnected size={14} />,
		group: "App",
		keywords: "api key provider deepseek zai",
	},
	{
		id: "source-control",
		label: "Source Control",
		icon: <IconGitBranch size={14} />,
		group: "Workspace",
		keywords: "git commit branch diff",
	},
	{
		id: "connections",
		label: "Connections",
		icon: <IconPlugConnected size={14} />,
		group: "Workspace",
		keywords: "ssh remote server",
	},
	{
		id: "archived",
		label: "Archived",
		icon: <IconArchive size={14} />,
		group: "Workspace",
		keywords: "old sessions history",
	},
	{
		id: "keybindings",
		label: "Keybindings",
		icon: <IconKeyboard size={14} />,
		group: "Workspace",
		keywords: "shortcuts keys hotkeys",
	},
	{
		id: "about",
		label: "About",
		icon: <IconInfoCircle size={14} />,
		group: "Workspace",
		keywords: "version info",
	},
];

const row =
	"flex items-center justify-between border-b border-ink-700/70 px-4 py-3";
const label = "text-[13px] text-ink-300";
const desc = "text-[11px] text-ink-500 mt-0.5";

function SectionContent({
	id,
	cwd,
	theme,
	onThemeChange,
	workingStyle,
	onWorkingStyleChange,
	models,
	currentModel,
	onSelectModel,
	diffWrap,
	onDiffWrapChange,
}: {
	id: SectionId;
	cwd: string;
	theme: ThemeId;
	onThemeChange: (theme: ThemeId) => void;
	workingStyle: WorkingStyleId;
	onWorkingStyleChange: (style: WorkingStyleId) => void;
	models: ModelInfo[];
	currentModel: string;
	onSelectModel: (compositeId: string) => void;
	diffWrap: boolean;
	onDiffWrapChange: (wrap: boolean) => void;
}): React.JSX.Element {
	switch (id) {
		case "appearance":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Theme</div>
							<div className={desc}>Color scheme for the app</div>
						</div>
						<select
							value={theme}
							onChange={(e) => onThemeChange(e.target.value as ThemeId)}
							className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none"
						>
							{THEMES.map((t) => (
								<option key={t.id} value={t.id}>
									{t.label}
								</option>
							))}
						</select>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Message density</div>
							<div className={desc}>
								How much tool detail to show by default
							</div>
						</div>
						<select className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none">
							<option>Comfortable</option>
							<option>Compact</option>
						</select>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Working indicator</div>
							<div className={desc}>Animated status while the agent works</div>
						</div>
						<select
							value={workingStyle}
							onChange={(e) =>
								onWorkingStyleChange(e.target.value as WorkingStyleId)
							}
							className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none"
						>
							{WORKING_STYLES.map((w) => (
								<option key={w.id} value={w.id} title={w.desc}>
									{w.label}
								</option>
							))}
						</select>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Show thinking blocks</div>
							<div className={desc}>
								Display the agent's reasoning as collapsible sections
							</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
				</div>
			);
		case "models":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Default model</div>
							<div className={desc}>Used when starting a new session</div>
						</div>
						<div className="relative">
							<select
								value={currentModel}
								onChange={(e) => onSelectModel(e.target.value)}
								className="appearance-none rounded-md border border-ink-700 bg-ink-900 py-1 pr-7 pl-2 font-mono text-[12px] text-ink-200 outline-none hover:border-ink-600 max-w-[260px]"
							>
								{Array.from(new Set(models.map((m) => m.provider))).map(
									(provider) => (
										<optgroup key={provider} label={provider}>
											{models
												.filter((m) => m.provider === provider)
												.map((m) => (
													<option
														key={`${m.provider}/${m.id}`}
														value={`${m.provider}/${m.id}`}
													>
														{m.id}
													</option>
												))}
										</optgroup>
									),
								)}
							</select>
						</div>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Auto-compaction</div>
							<div className={desc}>
								Summarize old context when the window fills
							</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Auto-retry</div>
							<div className={desc}>Retry failed turns automatically</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
				</div>
			);
		case "keybindings":
			return (
				<div>
					{[
						["Send message", "Enter"],
						["Newline", "⇧ Enter"],
						["Abort turn", "Esc"],
						["New session", "⌘ N"],
						["Toggle right panel", "⌘ B"],
						["Command palette", "⌘ K"],
						["Focus composer", "/"],
					].map(([k, v]) => (
						<div key={k} className={row}>
							<div className={label}>{k}</div>
							<kbd className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 font-mono text-[11px] text-ink-300">
								{v}
							</kbd>
						</div>
					))}
				</div>
			);
		case "archived":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Session storage</div>
							<div className={desc}>JSONL files under ~/.pi/agent/sessions</div>
						</div>
						<button className="rounded-md border border-ink-700 px-2 py-1 text-[12px] text-ink-300 hover:bg-ink-700">
							Open folder
						</button>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Auto-title sessions</div>
							<div className={desc}>Generate a title from the first prompt</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
				</div>
			);
		case "providers":
			return (
				<div>
					{[
						{ name: "DeepSeek", api: "deepseek", status: "connected" },
						{ name: "Z.ai GLM", api: "zai-coding-cn", status: "connected" },
						{
							name: "Local (xh_local)",
							api: "openai-completions",
							status: "connected",
						},
					].map((p) => (
						<div key={p.name} className={row}>
							<div>
								<div className={label}>{p.name}</div>
								<div className={`font-mono ${desc}`}>{p.api}</div>
							</div>
							<span className="flex items-center gap-1.5 text-[11px] text-accent-400">
								<span className="h-1.5 w-1.5 rounded-full bg-accent-400" />
								{p.status}
							</span>
						</div>
					))}
				</div>
			);
		case "source-control":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Default branch</div>
							<div className={desc}>Branches the agent creates work from</div>
						</div>
						<select className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none">
							<option>main</option>
							<option>dev</option>
						</select>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Show diffs inline</div>
							<div className={desc}>
								Render file changes in the message stream
							</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Wrap long lines</div>
							<div className={desc}>
								Soft-wrap long diff lines instead of horizontal scroll
							</div>
						</div>
						<input
							type="checkbox"
							checked={diffWrap}
							onChange={(e) => onDiffWrapChange(e.target.checked)}
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
				</div>
			);
		case "connections":
			return (
				<div className={row}>
					<div>
						<div className={label}>Remote connections</div>
						<div className={desc}>SSH / remote agent servers</div>
					</div>
					<span className="text-[11px] text-ink-500">none configured</span>
				</div>
			);
		case "about":
			return (
				<div className="px-4 py-6 text-center">
					<div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-ink-700 bg-ink-850 text-[20px] font-medium text-ink-100">
						π
					</div>
					<div className="text-[14px] font-medium text-ink-100">pi Desk</div>
					<div className="mt-1 font-mono text-[11px] text-ink-500">v0.2.0</div>
					<div className="mt-4 text-[11px] leading-relaxed text-ink-500">
						A desktop GUI for the pi coding agent.
					</div>
				</div>
			);
		default:
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Working directory</div>
							<div className={desc}>Where the agent runs commands</div>
						</div>
						<span className="max-w-[260px] truncate font-mono text-[12px] text-ink-400">
							{cwd}
						</span>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Launch on startup</div>
							<div className={desc}>Start the pi engine when the app opens</div>
						</div>
						<input
							type="checkbox"
							defaultChecked
							className="h-4 w-4 accent-accent-500"
						/>
					</div>
				</div>
			);
	}
}

/**
 * Settings — hermes OverlaySplitLayout pattern: left nav rail + right content.
 * Full-screen overlay over the app. Static shell for now; real read/write
 * (cwd, theme, providers) lands in a later iteration.
 */
export function SettingsOverlay({
	onClose,
	cwd,
	theme,
	onThemeChange,
	workingStyle,
	onWorkingStyleChange,
	models,
	currentModel,
	onSelectModel,
	diffWrap,
	onDiffWrapChange,
}: Props): React.JSX.Element {
	const [active, setActive] = useState<SectionId>("general");
	const [query, setQuery] = useState("");
	const groups = ["App", "Workspace"];
	useEscapeClose(true, onClose);

	const q = query.trim().toLowerCase();
	const visible = SECTIONS.filter(
		(s) => !q || s.label.toLowerCase().includes(q) || s.keywords.includes(q),
	);
	const activeSection = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0]!;

	return (
		<div
			className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm"
			onClick={onClose}
		>
			<div
				className="m-auto flex h-[80%] w-[85%] max-w-[900px] overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Left nav (t3code SettingsSidebarNav: search + grouped items) */}
				<aside className="flex w-56 shrink-0 flex-col border-r border-ink-700 bg-ink-950">
					<div className="flex items-center justify-between px-4 py-3">
						<span className="text-[13px] font-medium text-ink-200">
							Settings
						</span>
						<button
							onClick={onClose}
							className="flex h-6 w-6 items-center justify-center rounded text-ink-500 hover:bg-ink-700 hover:text-ink-200"
						>
							<IconX size={14} />
						</button>
					</div>
					{/* Search (t3code settingsSearch) */}
					<div className="px-3 pb-2">
						<div className="flex items-center gap-1.5 rounded-md border border-ink-700 bg-ink-900 px-2 py-1 focus-within:border-ink-600">
							<IconSearch size={12} className="shrink-0 text-ink-600" />
							<input
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder="Search settings…"
								className="w-full bg-transparent text-[12px] text-ink-200 outline-none placeholder:text-ink-600"
							/>
						</div>
					</div>
					<div className="flex-1 overflow-y-auto px-2 pb-4">
						{groups.map((g) => {
							const items = visible.filter((s) => s.group === g);
							if (items.length === 0) return null;
							return (
								<div key={g}>
									<div className="px-2 pt-3 pb-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
										{g}
									</div>
									{items.map((s) => (
										<button
											key={s.id}
											onClick={() => setActive(s.id)}
											className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors ${
												active === s.id
													? "bg-ink-700 text-ink-100"
													: "text-ink-400 hover:bg-ink-700/40 hover:text-ink-200"
											}`}
										>
											<span
												className={
													active === s.id ? "text-accent-400" : "text-ink-600"
												}
											>
												{s.icon}
											</span>
											{s.label}
										</button>
									))}
								</div>
							);
						})}
						{visible.length === 0 && (
							<div className="px-2 pt-4 text-[12px] text-ink-600">
								No results for “{query}”
							</div>
						)}
					</div>
				</aside>

				{/* Content */}
				<div className="flex-1 overflow-y-auto">
					<div className="flex items-center justify-between px-6 pt-4 pb-2">
						<h2 className="text-[15px] font-medium text-ink-100">
							{activeSection.label}
						</h2>
						{active === "general" && (
							<button className="flex items-center gap-1 text-[11px] text-ink-500 transition-colors hover:text-ink-200">
								<IconArchive size={11} /> Restore defaults
							</button>
						)}
					</div>
					<SectionContent
						id={activeSection.id}
						cwd={cwd}
						theme={theme}
						onThemeChange={onThemeChange}
						workingStyle={workingStyle}
						onWorkingStyleChange={onWorkingStyleChange}
						models={models}
						currentModel={currentModel}
						onSelectModel={onSelectModel}
						diffWrap={diffWrap}
						onDiffWrapChange={onDiffWrapChange}
					/>
				</div>
			</div>
		</div>
	);
}
