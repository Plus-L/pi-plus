import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { RpcCommandInfo } from "../env";

/** A command that opens a GUI action instead of inserting text. */
export type SlashCommandAction =
	| "model"
	| "settings"
	| "new"
	| "quit"
	| "reload";

/** Where a palette row comes from: our hardcoded builtins or the engine. */
export type SlashCommandKind = "builtin" | "extension" | "prompt" | "skill";

/** A selectable slash command shown in the "/" popup. */
export interface SlashCommand {
	name: string;
	description: string;
	/** Optional trailing hint like "<provider/model>" (kept short). */
	hint?: string;
	/**
	 * When set, selecting this command performs a GUI action (opens a dialog /
	 * session / window) instead of inserting "/name" into the editor.
	 */
	action?: SlashCommandAction;
	kind?: SlashCommandKind;
}

/**
 * pi's built-in slash commands (mirrors @earendil-works/pi-coding-agent
 * BUILTIN_SLASH_COMMANDS). Kept here so the palette has real, current
 * commands without a round-trip to the engine. Engine-provided commands
 * (skills, prompt templates, extension commands) are appended after these.
 */
export const BUILTIN_COMMANDS: SlashCommand[] = [
	{ name: "settings", description: "Open settings menu", action: "settings" },
	{
		name: "model",
		description: "Select model",
		hint: "<provider/model>",
		action: "model",
	},
	{
		name: "scoped-models",
		description: "Enable/disable models for Ctrl+P cycling",
	},
	{ name: "export", description: "Export session", hint: ".html/.jsonl" },
	{ name: "import", description: "Import and resume a session" },
	{ name: "share", description: "Share session as a secret gist" },
	{ name: "copy", description: "Copy last agent message to clipboard" },
	{ name: "name", description: "Set session display name" },
	{ name: "session", description: "Show session info and stats" },
	{ name: "changelog", description: "Show changelog entries" },
	{ name: "hotkeys", description: "Show all keyboard shortcuts" },
	{ name: "fork", description: "Create a fork from a previous message" },
	{ name: "clone", description: "Duplicate the session at current position" },
	{ name: "tree", description: "Navigate session tree branches" },
	{ name: "trust", description: "Save project trust decision" },
	{ name: "login", description: "Configure provider auth", hint: "<provider>" },
	{ name: "logout", description: "Remove provider authentication" },
	{ name: "new", description: "Start a new session", action: "new" },
	{ name: "compact", description: "Manually compact session context" },
	{ name: "resume", description: "Resume a different session" },
	{
		name: "reload",
		description: "Reload keybindings, extensions, skills, prompts",
		action: "reload",
	},
	{ name: "quit", description: "Quit the app", action: "quit" },
];

const SOURCE_KIND: Record<RpcCommandInfo["source"], SlashCommandKind> = {
	extension: "extension",
	prompt: "prompt",
	skill: "skill",
};

/** Human label for each non-builtin group, shown as a divider. */
const GROUP_LABEL: Partial<Record<SlashCommandKind, string>> = {
	skill: "Skills",
	prompt: "Prompts",
	extension: "Extensions",
};

/** Render a command as its palette text: builtins show "/name", engine skills show "/skill:name". */
export function commandLabel(cmd: SlashCommand): string {
	return `/${cmd.name}`;
}

function matches(q: string, value: string): boolean {
	return value.toLowerCase().startsWith(q) || value.toLowerCase().includes(q);
}

/**
 * Combine the built-in commands and the engine-provided commands (from
 * get_commands: skills, prompt templates, extension commands), filtered by
 * the text typed after "/". Empty query returns everything. Engine commands
 * are tagged `kind` so the menu can group them; their `name` is already the
 * invocation name (skills arrive as `skill:<name>`), so inserting `/{name}`
 * is correct for all sources.
 */
export function filterCommands(
	query: string,
	commands: RpcCommandInfo[] = [],
): SlashCommand[] {
	const engine: SlashCommand[] = commands.map((c) => ({
		name: c.name,
		description: c.description,
		kind: SOURCE_KIND[c.source],
	}));
	if (!query) return [...BUILTIN_COMMANDS, ...engine];
	const q = query.toLowerCase();

	const builtinPrefix = BUILTIN_COMMANDS.filter((c) =>
		c.name.toLowerCase().startsWith(q),
	);
	const builtinRest = BUILTIN_COMMANDS.filter(
		(c) =>
			!builtinPrefix.includes(c) &&
			(c.name.toLowerCase().includes(q) ||
				c.description.toLowerCase().includes(q)),
	);
	const matchedEngine = engine.filter(
		(c) => matches(q, c.name) || matches(q, c.description),
	);
	return [...builtinPrefix, ...builtinRest, ...matchedEngine];
}

interface Props {
	open: boolean;
	query: string;
	items: SlashCommand[];
	active: number;
	onActiveChange: (index: number) => void;
	onSelect: (command: SlashCommand) => void;
}

/**
 * "/" command popup - appears above the composer. Presentational: the parent
 * owns open/query/items/active so the textarea can drive keyboard navigation.
 * Built-in commands are listed first, then engine-provided commands grouped
 * by source (Skills / Prompts / Extensions) with a small divider. Entrance is
 * a quiet spring rise+settle; honoured only when motion is allowed.
 */
export function SlashCommandMenu({
	open,
	items,
	active,
	onActiveChange,
	onSelect,
}: Props): React.JSX.Element {
	const listRef = useRef<HTMLDivElement>(null);
	const reduce = useReducedMotion();

	// Keep the active row visible when it changes. Only run on active change -
	// not when the list count shifts - to avoid a forced scroll per keystroke.
	useEffect(() => {
		if (!listRef.current || items.length === 0) return;
		const el = listRef.current.querySelector<HTMLElement>(
			`[data-cmd-index="${active}"]`,
		);
		el?.scrollIntoView({ block: "nearest" });
	}, [active]);

	return (
		<AnimatePresence>
			{open && items.length > 0 && (
				<motion.div
					initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
					animate={{ opacity: 1, y: 0, scale: 1 }}
					exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
					transition={
						reduce
							? { duration: 0 }
							: { type: "spring", stiffness: 420, damping: 34, mass: 0.9 }
					}
					style={{ transformOrigin: "0 100%" }}
					className="absolute inset-x-0 bottom-full mb-2 overflow-hidden rounded-[12px] border border-ink-700 bg-ink-900 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.8),0_1px_0_rgba(255,255,255,0.04)_inset]"
				>
					<div className="flex items-center justify-between border-b border-ink-700/60 px-3 py-1.5">
						<span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-500">
							Commands
						</span>
						<span className="font-mono text-[10px] text-ink-600">
							{items.length} results
						</span>
					</div>
					<div ref={listRef} className="max-h-64 overflow-y-auto p-1">
						{items.map((c, i) => {
							const label = c.kind ? GROUP_LABEL[c.kind] : undefined;
							const showDivider =
								!!label && (i === 0 || items[i - 1]?.kind !== c.kind);
							return (
								<div key={`${c.kind}:${c.name}`}>
									{showDivider && (
										<div className="px-2.5 pt-2 pb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-500">
											{label}
										</div>
									)}
									<button
										type="button"
										data-cmd-index={i}
										onMouseEnter={() => onActiveChange(i)}
										onMouseDown={(e) => e.preventDefault()}
										onClick={() => onSelect(c)}
										className={`flex w-full items-baseline gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left transition-colors ${
											active === i
												? "bg-accent-500/10 text-accent-300"
												: "text-ink-300 hover:bg-ink-800"
										}`}
									>
										<span className="shrink-0 font-mono text-[12px]">
											{commandLabel(c)}
										</span>
										<span
											className={`min-w-0 flex-1 truncate text-[11px] ${
												active === i ? "text-accent-300/70" : "text-ink-500"
											}`}
										>
											{c.description}
										</span>
										{c.hint && (
											<span className="shrink-0 font-mono text-[10px] text-ink-600">
												{c.hint}
											</span>
										)}
									</button>
								</div>
							);
						})}
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
