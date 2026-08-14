import { useEffect, useState } from "react";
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
	IconRefresh,
	IconChartBar,
} from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import { SPRINGS, EASE_OUT } from "../motionTokens";
import { useEscapeClose } from "./useEscapeClose";
import { THEMES, type ThemeId } from "../themes";
import {
	DEFAULT_CODE_FAMILY,
	DEFAULT_INTERFACE_FAMILY,
	MAX_CODE_SIZE,
	MAX_INTERFACE_SIZE,
	MIN_CODE_SIZE,
	MIN_INTERFACE_SIZE,
} from "../fonts";
import { FontFamilyPicker } from "./FontFamilyPicker";
import { Select } from "./Select";
import { Toggle } from "./Toggle";
import {
	WORKING_STYLES,
	WorkingIndicator,
	type WorkingStyleId,
} from "./WorkingIndicator";
import type { ModelInfo } from "./ModelPicker";
import { t, LANGS, type Lang } from "../i18n";
import { UsageStats } from "./UsageStats";

interface Props {
	onClose: () => void;
	/** Section to open initially (e.g. "usage" when launched from Home). */
	initialSection?: SectionId;
	cwd: string;
	theme: ThemeId;
	onThemeChange: (theme: ThemeId) => void;
	workingStyle: WorkingStyleId;
	onWorkingStyleChange: (style: WorkingStyleId) => void;
	models: ModelInfo[];
	currentModel: string;
	onSelectModel: (compositeId: string) => void;
	autoCompaction: boolean;
	onToggleCompaction: (enabled: boolean) => void;
	autoRetry: boolean;
	onToggleRetry: (enabled: boolean) => void;
	/** Steer queue mode. true = "one-at-a-time" (only first queued steer runs),
	 *  false = "all". */
	steeringOneAtATime: boolean;
	onSteeringModeChange: (oneAtATime: boolean) => void;
	followUpOneAtATime: boolean;
	onFollowUpModeChange: (oneAtATime: boolean) => void;
	authStatus: Record<string, "ready" | "not_ready" | "invalid">;
	onRefreshAuth: () => void;
	diffWrap: boolean;
	onDiffWrapChange: (wrap: boolean) => void;
	lang: Lang;
	onLangChange: (lang: Lang) => void;
	fontFamilyInterface: string;
	onFontFamilyInterfaceChange: (family: string) => void;
	fontFamilyCode: string;
	onFontFamilyCodeChange: (family: string) => void;
	fontSizeInterface: number;
	onFontSizeInterfaceChange: (px: number) => void;
	fontSizeCode: number;
	onFontSizeCodeChange: (px: number) => void;
}

export type SectionId =
	| "general"
	| "appearance"
	| "models"
	| "providers"
	| "source-control"
	| "connections"
	| "archived"
	| "usage"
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
		label: "general",
		icon: <IconSettings size={14} />,
		group: "App",
		keywords: "basic startup cwd directory",
	},
	{
		id: "appearance",
		label: "appearance",
		icon: <IconPalette size={14} />,
		group: "App",
		keywords: "theme dark light density font",
	},
	{
		id: "models",
		label: "models",
		icon: <IconBrain size={14} />,
		group: "App",
		keywords: "llm model default compaction retry",
	},
	{
		id: "providers",
		label: "providers",
		icon: <IconPlugConnected size={14} />,
		group: "App",
		keywords: "api key provider deepseek zai",
	},
	{
		id: "source-control",
		label: "source-control",
		icon: <IconGitBranch size={14} />,
		group: "Workspace",
		keywords: "git commit branch diff",
	},
	{
		id: "connections",
		label: "connections",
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
		id: "usage",
		label: "usage",
		icon: <IconChartBar size={14} />,
		group: "Workspace",
		keywords: "stats statistics tokens cost heatmap usage",
	},
	{
		id: "keybindings",
		label: "keybindings",
		icon: <IconKeyboard size={14} />,
		group: "Workspace",
		keywords: "shortcuts keys hotkeys",
	},
	{
		id: "about",
		label: "about",
		icon: <IconInfoCircle size={14} />,
		group: "Workspace",
		keywords: "version info",
	},
];

const row =
	"flex items-center justify-between border-b border-ink-700/50 px-4 py-3 last:border-b-0";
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
	autoCompaction,
	onToggleCompaction,
	autoRetry,
	onToggleRetry,
	steeringOneAtATime,
	onSteeringModeChange,
	followUpOneAtATime,
	onFollowUpModeChange,
	authStatus,
	onRefreshAuth,
	diffWrap,
	onDiffWrapChange,
	lang,
	onLangChange,
	fontFamilyInterface,
	onFontFamilyInterfaceChange,
	fontFamilyCode,
	onFontFamilyCodeChange,
	fontSizeInterface,
	onFontSizeInterfaceChange,
	fontSizeCode,
	onFontSizeCodeChange,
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
	autoCompaction: boolean;
	onToggleCompaction: (enabled: boolean) => void;
	autoRetry: boolean;
	onToggleRetry: (enabled: boolean) => void;
	/** Steer queue mode. true = "one-at-a-time" (only first queued steer runs),
	 *  false = "all". */
	steeringOneAtATime: boolean;
	onSteeringModeChange: (oneAtATime: boolean) => void;
	followUpOneAtATime: boolean;
	onFollowUpModeChange: (oneAtATime: boolean) => void;
	authStatus: Record<string, "ready" | "not_ready" | "invalid">;
	onRefreshAuth: () => void;
	diffWrap: boolean;
	onDiffWrapChange: (wrap: boolean) => void;
	lang: Lang;
	onLangChange: (lang: Lang) => void;
	fontFamilyInterface: string;
	onFontFamilyInterfaceChange: (family: string) => void;
	fontFamilyCode: string;
	onFontFamilyCodeChange: (family: string) => void;
	fontSizeInterface: number;
	onFontSizeInterfaceChange: (px: number) => void;
	fontSizeCode: number;
	onFontSizeCodeChange: (px: number) => void;
}): React.JSX.Element {
	switch (id) {
		case "appearance":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>Theme</div>
							<div className={desc}>{t("theme_desc")}</div>
						</div>
							<Select
								value={theme}
								onChange={(v) => onThemeChange(v as ThemeId)}
								options={THEMES.map((th) => ({
									value: th.id,
									label: th.label,
								}))}
								ariaLabel={t("theme_desc")}
							/>
					</div>
					<div className="px-4 pt-3 pb-1 text-[10px] font-medium tracking-widest text-ink-500 uppercase">
						{t("typography")}
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("interface_font")}</div>
							<div className={desc}>{t("interface_font_desc")}</div>
						</div>
						<div className="flex items-center gap-2">
							<FontFamilyPicker
								value={fontFamilyInterface}
								onChange={onFontFamilyInterfaceChange}
								defaultLabel={DEFAULT_INTERFACE_FAMILY}
								ariaLabel={t("interface_font")}
							/>
							<label className="flex items-center gap-1">
								<FontSizeInput
									value={fontSizeInterface}
									min={MIN_INTERFACE_SIZE}
									max={MAX_INTERFACE_SIZE}
									onCommit={onFontSizeInterfaceChange}
									ariaLabel={t("interface_font") + " size"}
								/>
								<span className="text-[11px] text-ink-500">px</span>
							</label>
						</div>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("code_font")}</div>
							<div className={desc}>{t("code_font_desc")}</div>
						</div>
						<div className="flex items-center gap-2">
							<FontFamilyPicker
								value={fontFamilyCode}
								onChange={onFontFamilyCodeChange}
								mono
								defaultLabel={DEFAULT_CODE_FAMILY}
								ariaLabel={t("code_font")}
							/>
							<label className="flex items-center gap-1">
								<FontSizeInput
									value={fontSizeCode}
									min={MIN_CODE_SIZE}
									max={MAX_CODE_SIZE}
									onCommit={onFontSizeCodeChange}
									ariaLabel={t("code_font") + " size"}
								/>
								<span className="text-[11px] text-ink-500">px</span>
							</label>
						</div>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("message_density")}</div>
							<div className={desc}>{t("message_density_desc")}</div>
						</div>
							<Select
								value="comfortable"
								onChange={() => {}}
								options={[
									{ value: "comfortable", label: "Comfortable" },
									{ value: "compact", label: "Compact" },
								]}
								ariaLabel={t("message_density")}
							/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("working_indicator")}</div>
							<div className={desc}>{t("working_indicator_desc")}</div>
						</div>
						<div className="flex items-center gap-3">
							{/* Live preview: the real indicator, animating in its actual style */}
							<div className="flex h-6 w-24 items-center justify-center rounded-md border border-ink-700 bg-ink-950">
								<WorkingIndicator style={workingStyle} />
							</div>
								<Select
									value={workingStyle}
									onChange={(v) =>
										onWorkingStyleChange(v as WorkingStyleId)
									}
									options={WORKING_STYLES.map((w) => ({
										value: w.id,
										label: w.label,
										title: w.desc,
									}))}
									ariaLabel={t("working_indicator")}
								/>
						</div>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("show_thinking")}</div>
							<div className={desc}>{t("show_thinking_desc")}</div>
						</div>
						<Toggle defaultChecked aria-label={t("show_thinking")} />
					</div>
				</div>
			);
		case "models":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>{t("default_model")}</div>
							<div className={desc}>{t("default_model_desc")}</div>
						</div>
						<Select
							value={currentModel}
							onChange={onSelectModel}
							className="font-mono max-w-[260px]"
							ariaLabel={t("default_model")}
							options={models.map((m) => ({
								value: `${m.provider}/${m.id}`,
								label: m.id,
								group: m.provider,
							}))}
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("auto_compaction")}</div>
							<div className={desc}>{t("auto_compaction_desc")}</div>
						</div>
						<Toggle
							checked={autoCompaction}
							onChange={onToggleCompaction}
							aria-label={t("auto_compaction")}
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("auto_retry")}</div>
							<div className={desc}>{t("auto_retry_desc")}</div>
						</div>
						<Toggle
							checked={autoRetry}
							onChange={onToggleRetry}
							aria-label={t("auto_retry")}
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Steer one at a time</div>
							<div className={desc}>
								When on, only the first mid-run steer runs each turn; the rest
								are drained. Off = every queued steer is applied.
							</div>
						</div>
						<Toggle
							checked={steeringOneAtATime}
							onChange={onSteeringModeChange}
							aria-label="Steer one at a time"
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>Follow-up one at a time</div>
							<div className={desc}>
								When on, only the first follow-up message runs after this turn;
								the rest queue. Off = all follow-ups run in sequence.
							</div>
						</div>
						<Toggle
							checked={followUpOneAtATime}
							onChange={onFollowUpModeChange}
							aria-label="Follow-up one at a time"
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
							<div className={label}>{t("session_storage")}</div>
							<div className={desc}>{t("session_storage_desc")}</div>
						</div>
						<button className="rounded-md border border-ink-700 px-2 py-1 text-[12px] text-ink-300 transition-all duration-150 hover:border-ink-600 hover:bg-ink-800 active:scale-95">
							{t("open_folder")}
						</button>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("auto_title")}</div>
							<div className={desc}>{t("auto_title_desc")}</div>
						</div>
						<Toggle defaultChecked aria-label={t("auto_title")} />
					</div>
				</div>
			);
		case "providers":
			return (
				<div>
					<div className="flex items-center justify-between px-4 pt-2 pb-1">
						<div className={desc}>{t("providers_auth_desc")}</div>
						<button
							onClick={onRefreshAuth}
							className="flex items-center gap-1 rounded-md border border-ink-700 px-2 py-1 text-[11px] text-ink-300 transition-colors hover:bg-ink-700"
						>
							<IconRefresh size={11} /> {t("refresh")}
						</button>
					</div>
					{Object.keys(authStatus).length === 0 ? (
						<div className="px-4 py-3 text-[12px] text-ink-600">
							{t("providers_empty")}
						</div>
					) : (
						Object.entries(authStatus).map(([name, status]) => (
							<div key={name} className={row}>
								<div>
									<div className={label}>{name}</div>
									<div className={`font-mono ${desc}`}>{name}</div>
								</div>
								<span
									className={`flex items-center gap-1.5 text-[11px] ${
										status === "ready" ? "text-accent-400" : "text-err-400"
									}`}
								>
									<span
										className={`h-1.5 w-1.5 rounded-full ${
											status === "ready" ? "bg-accent-400" : "bg-err-400"
										}`}
									/>
									{status === "ready" ? t("connected") : t("not_configured")}
								</span>
							</div>
						))
					)}
				</div>
			);
		case "source-control":
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>{t("default_branch")}</div>
							<div className={desc}>{t("default_branch_desc")}</div>
						</div>
						<Select
							value="main"
							onChange={() => {}}
							options={[
								{ value: "main", label: "main" },
								{ value: "dev", label: "dev" },
							]}
							ariaLabel={t("default_branch")}
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("show_diffs_inline")}</div>
							<div className={desc}>{t("show_diffs_inline_desc")}</div>
						</div>
						<Toggle defaultChecked aria-label={t("show_diffs_inline")} />
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("wrap_long_lines")}</div>
							<div className={desc}>{t("wrap_long_lines_desc")}</div>
						</div>
						<Toggle
							checked={diffWrap}
							onChange={onDiffWrapChange}
							aria-label={t("wrap_long_lines")}
						/>
					</div>
				</div>
			);
		case "connections":
			return (
				<div className={row}>
					<div>
						<div className={label}>{t("remote_connections")}</div>
						<div className={desc}>{t("remote_connections_desc")}</div>
					</div>
					<span className="text-[11px] text-ink-500">
						{t("no_connections")}
					</span>
				</div>
			);
		case "about":
			return (
				<div className="px-4 py-6 text-center">
					<div className="mx-auto mb-3 h-11 w-11">
						<img
							src="/icon.svg"
							alt=""
							aria-hidden
							className="h-11 w-11 select-none"
						/>
					</div>
					<div className="text-[14px] font-medium text-ink-100">pi Desk</div>
					<div className="mt-1 font-mono text-[11px] text-ink-500">v0.2.0</div>
					<div className="mt-4 text-[11px] leading-relaxed text-ink-500">
						A desktop GUI for the pi coding agent.
					</div>
				</div>
			);
		case "usage":
			return (
				<div className="p-4">
					<UsageStats />
				</div>
			);
		default:
			return (
				<div>
					<div className={row}>
						<div>
							<div className={label}>{t("language")}</div>
							<div className={desc}>{t("language_desc")}</div>
						</div>
						<Select
							value={lang}
							onChange={(v) => onLangChange(v as Lang)}
							options={LANGS.map((l) => ({ value: l.id, label: l.label }))}
							ariaLabel={t("language")}
						/>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("working_directory")}</div>
							<div className={desc}>{t("working_directory_desc")}</div>
						</div>
						<span className="max-w-[260px] truncate font-mono text-[12px] text-ink-400">
							{cwd}
						</span>
					</div>
					<div className={row}>
						<div>
							<div className={label}>{t("launch_on_startup")}</div>
							<div className={desc}>{t("launch_on_startup_desc")}</div>
						</div>
						<Toggle defaultChecked aria-label={t("launch_on_startup")} />
					</div>
				</div>
			);
	}
}

/**
 * Settings — hermes OverlaySplitLayout pattern: left nav rail + right content.
 * Full-screen overlay over the app. Static shell for now; real read/write
 * (cwd, theme, providers) lands in a later iteration.
 *
 * Root is a motion element so App's AnimatePresence can run the exit
 * animation (backdrop fade + panel settle).
 */
/**
 * Font-size stepper. The draft is LOCAL state so typing never re-renders App
 * or rewrites the CSS variables per keystroke (that used to trigger a global
 * reflow on every digit). Commits on blur / Enter; Esc restores the last
 * committed size.
 */
function FontSizeInput({
	value,
	min,
	max,
	onCommit,
	ariaLabel,
}: {
	value: number;
	min: number;
	max: number;
	onCommit: (px: number) => void;
	ariaLabel: string;
}): React.JSX.Element {
	const [draft, setDraft] = useState(String(value));
	const [focused, setFocused] = useState(false);

	// Adopt an external change (clamp from App) while not being edited.
	useEffect(() => {
		if (!focused) setDraft(String(value));
	}, [value, focused]);

	function commit(): void {
		const raw = Number(draft);
		if (!Number.isFinite(raw)) {
			setDraft(String(value));
			return;
		}
		const clamped = Math.min(max, Math.max(min, Math.round(raw)));
		onCommit(clamped);
		setDraft(String(clamped));
	}

	return (
		<input
			type="number"
			min={min}
			max={max}
			step={1}
			value={draft}
			aria-label={ariaLabel}
			onChange={(e) => setDraft(e.target.value)}
			onFocus={() => setFocused(true)}
			onBlur={() => {
				setFocused(false);
				commit();
			}}
			onKeyDown={(e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					(e.target as HTMLInputElement).blur();
				} else if (e.key === "Escape") {
					e.preventDefault();
					setDraft(String(value));
					(e.target as HTMLInputElement).blur();
				}
			}}
			className="w-14 rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-center text-[12px] text-ink-200 outline-none transition-colors duration-150 hover:border-ink-600 focus:border-accent-400 focus:ring-2 focus:ring-accent-500/25"
		/>
	);
}

export function SettingsOverlay({
	onClose,
	initialSection,
	cwd,
	theme,
	onThemeChange,
	workingStyle,
	onWorkingStyleChange,
	models,
	currentModel,
	onSelectModel,
	autoCompaction,
	onToggleCompaction,
	autoRetry,
	onToggleRetry,
	steeringOneAtATime,
	onSteeringModeChange,
	followUpOneAtATime,
	onFollowUpModeChange,
	authStatus,
	onRefreshAuth,
	diffWrap,
	onDiffWrapChange,
	lang,
	onLangChange,
	fontFamilyInterface,
	onFontFamilyInterfaceChange,
	fontFamilyCode,
	onFontFamilyCodeChange,
	fontSizeInterface,
	onFontSizeInterfaceChange,
	fontSizeCode,
	onFontSizeCodeChange,
}: Props): React.JSX.Element {
	const [active, setActive] = useState<SectionId>(initialSection ?? "general");
	const [query, setQuery] = useState("");
	const groups = ["App", "Workspace"];
	useEscapeClose(true, onClose);
	const reduce = useReducedMotion();

	const q = query.trim().toLowerCase();
	const visible = SECTIONS.filter(
		(s) => !q || s.label.toLowerCase().includes(q) || s.keywords.includes(q),
	);
	const activeSection = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0]!;

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reduce ? 0 : 0.16 }}
			/* No backdrop-blur: engine output may keep streaming under the
			   overlay; a blurred scrim would re-composite the window per token. */
			className="fixed inset-0 z-50 flex bg-black/70"
			onClick={onClose}
		>
			<motion.div
				initial={reduce ? false : { opacity: 0, y: 14, scale: 0.98 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
				transition={
					reduce
						? { duration: 0 }
						: SPRINGS.glide
				}
				className="m-auto flex h-[80%] w-[85%] max-w-[900px] overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Left nav (t3code SettingsSidebarNav: search + grouped items) */}
				<aside className="flex w-56 shrink-0 flex-col border-r border-ink-700 bg-ink-950">
					<div className="flex items-center justify-between px-4 py-3">
						<span className="text-[13px] font-medium text-ink-200">
							{t("settings")}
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
							<div className="flex items-center gap-1.5 rounded-md border border-ink-700 bg-ink-900 px-2 py-1">
							<IconSearch size={12} className="shrink-0 text-ink-600" />
							<input
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								onKeyDown={(e) => {
									// Escape clears the search first; a second Escape
									// (query already empty) falls through to the
									// overlay's Escape-to-close.
									if (e.key === "Escape" && query !== "") {
										e.preventDefault();
										e.stopPropagation();
										setQuery("");
									}
								}}
								placeholder={t("search_settings")}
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
											{t(s.label)}
										</button>
									))}
								</div>
							);
						})}
						{visible.length === 0 && (
							<div className="px-2 pt-4 text-[12px] text-ink-600">
								{t("no_results")} “{query}”
							</div>
						)}
					</div>
				</aside>

				{/* Content */}
				<div className="flex-1 overflow-y-auto">
					<div className="flex items-center justify-between px-6 pt-4 pb-2">
						<h2 className="text-[15px] font-medium text-ink-100">
							{t(activeSection.label)}
						</h2>
						{active === "general" && (
							<button className="flex items-center gap-1 text-[11px] text-ink-500 transition-colors hover:text-ink-200">
								<IconArchive size={11} /> {t("restore_defaults")}
							</button>
						)}
					</div>
					{/* Section content crossfades on nav switch (state transition cue) */}
					<motion.div
						key={activeSection.id}
						initial={reduce ? false : { opacity: 0, x: 8 }}
						animate={{ opacity: 1, x: 0 }}
						transition={{ duration: 0.18, ease: EASE_OUT }}
					>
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
							autoCompaction={autoCompaction}
							onToggleCompaction={onToggleCompaction}
							autoRetry={autoRetry}
							onToggleRetry={onToggleRetry}
							steeringOneAtATime={steeringOneAtATime}
							onSteeringModeChange={onSteeringModeChange}
							followUpOneAtATime={followUpOneAtATime}
							onFollowUpModeChange={onFollowUpModeChange}
							authStatus={authStatus}
							onRefreshAuth={onRefreshAuth}
							diffWrap={diffWrap}
							onDiffWrapChange={onDiffWrapChange}
							lang={lang}
							onLangChange={onLangChange}
							fontFamilyInterface={fontFamilyInterface}
							onFontFamilyInterfaceChange={onFontFamilyInterfaceChange}
							fontFamilyCode={fontFamilyCode}
							onFontFamilyCodeChange={onFontFamilyCodeChange}
							fontSizeInterface={fontSizeInterface}
							onFontSizeInterfaceChange={onFontSizeInterfaceChange}
							fontSizeCode={fontSizeCode}
							onFontSizeCodeChange={onFontSizeCodeChange}
						/>
					</motion.div>
				</div>
			</motion.div>
		</motion.div>
	);
}
