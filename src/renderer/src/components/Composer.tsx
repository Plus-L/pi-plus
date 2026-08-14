import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
	IconArrowUp,
	IconSquare,
	IconPaperclip,
	IconBrain,
	IconChevronDown,
	IconFolder,
	IconFolderOpen,
	IconX,
	IconRouteAltLeft,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SPRINGS } from "../motionTokens";
import {
	SlashCommandMenu,
	filterCommands,
	type SlashCommand,
} from "./SlashCommandMenu";
import { useEscapeClose } from "./useEscapeClose";
import type { RpcCommandInfo, ImageContent } from "../env";
import { t } from "../i18n";
import {
	fileToAttachment,
	toImageContent,
	type ImageAttachment,
} from "../imageAttachment";

interface Props {
	value: string;
	onChange: (value: string) => void;
	/** Engine-provided commands (skills, prompt templates, extensions) shown in the "/" palette. */
	commands: RpcCommandInfo[];
	/** Current model label (composite "provider/id" shown in the bottom toolbar). */
	model: string;
	/** Current working directory (project selector in the toolbar). */
	cwd: string;
	/** Recently used project directories, offered in the project selector. */
	recentProjects: string[];
	/** Starts the engine in a new working directory. */
	onSelectProject: (dir: string) => void;
	/** Opens the model picker dialog. */
	onOpenModelPicker: () => void;
	/** Opens the settings overlay (slash /settings). */
	onOpenSettings: () => void;
	/** Starts a new session (slash /new). */
	onNewSession: () => void;
	/** Closes the app window (slash /quit). */
	onQuit: () => void;
	/** Re-spawns the pi engine (slash /reload). */
	onReload: () => void;
	/** Sends the prompt (Cmd/Ctrl+Enter or Send button). Images are optional
	 *  accompaniments read from attachments; a non-empty text is still required. */
	onSend: (text: string, images?: ImageContent[]) => void;
	/** Queue a steering message mid-turn (pi steer) while `running` is true.
	 *  Distinct from onSend (prompt), which errors on a busy engine. */
	onSteer?: (text: string, images?: ImageContent[]) => void;
	/** While true, the composer shows a stop button instead of send. */
	running?: boolean;
	onStop?: () => void;
	disabled?: boolean;
}

/**
 * Composer — t3code ChatComposer pattern: rounded-[20px] surface, prompt
 * editor on top, bottom toolbar (justify-between) with the model picker on
 * the left and send/attach on the right. The draft is local component state
 * (keyed per tab in App) so typing never re-renders the app shell. A leading
 * "/" opens the command palette above the surface.
 */
function ComposerInner({
	value,
	onChange,
	commands,
	model,
	cwd,
	recentProjects,
	onSelectProject,
	onOpenModelPicker,
	onOpenSettings,
	onNewSession,
	onQuit,
	onReload,
	onSend,
	onSteer,
	running,
	onStop,
	disabled,
}: Props): React.JSX.Element {
	// Local draft: the user's typing lives here so a keystroke re-renders only
	// this Composer, never the whole App. `value` is the per-tab seed (each tab
	// mounts its own Composer via `key` in App); the draft is pushed back to App
	// once on blur so unsent text survives a tab switch.
	const [draft, setDraft] = useState(value);
	const canSend = draft.trim().length > 0 && !disabled;
	const editorRef = useRef<HTMLTextAreaElement>(null);

	// Pick up an external seed change (e.g. a fork's continuation prompt set
	// on the tab's input). Only adopt it when the editor isn't focused — so
	// mid-typing edits are never clobbered — and it actually differs. This is
	// the one channel (besides the mount seed) through which App writes here.
	useEffect(() => {
		if (value === draft) return;
		const focused =
			document.activeElement === editorRef.current;
		if (!focused) setDraft(value);
		// eslint-disable-next-line react-hooks/exhaustive-deps -- draft is intentionally read once per value change
	}, [value]);

	// Image attachments live here (local) so attaching re-renders only this
	// Composer — never the app shell. Cleared on send alongside the draft.
	const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
	const fileInputRef = useRef<HTMLInputElement>(null);

	/** Read FileList/File[] into attachments, skipping non-images and oversize. */
	async function addFiles(files: ArrayLike<File>): Promise<void> {
		const arr = Array.from(files);
		const results = await Promise.all(arr.map(fileToAttachment));
		const valid = results.filter((r): r is ImageAttachment => r !== null);
		if (valid.length > 0) setAttachments((prev) => [...prev, ...valid]);
	}

	function removeAttachment(id: string): void {
		setAttachments((prev) => prev.filter((a) => a.id !== id));
	}

	// Project selector popup (t3code ComposerSelectControl pattern). Fixed
	// positioning keeps it out of the toolbar's overflow-x-auto clip.
	const [projectOpen, setProjectOpen] = useState(false);
	const [projectPos, setProjectPos] = useState<{
		left: number;
		top: number;
	} | null>(null);
	const projectBtnRef = useRef<HTMLButtonElement>(null);
	useEscapeClose(projectOpen, () => setProjectOpen(false));
	const reduce = useReducedMotion();
	const projects = useMemo(() => {
		const seen = new Set<string>();
		const list: string[] = [];
		const push = (d: string): void => {
			const v = d.trim();
			if (v && !seen.has(v)) {
				seen.add(v);
				list.push(v);
			}
		};
		push(cwd);
		recentProjects.forEach(push);
		return list;
	}, [cwd, recentProjects]);

	function toggleProjectMenu(): void {
		if (disabled) return;
		if (projectOpen) {
			setProjectOpen(false);
			return;
		}
		const el = projectBtnRef.current;
		if (el) {
			const r = el.getBoundingClientRect();
			setProjectPos({ left: r.left, top: r.top });
		}
		setProjectOpen(true);
	}

	function selectProject(dir: string): void {
		setProjectOpen(false);
		if (dir !== cwd) onSelectProject(dir);
	}

	/** Open File Explorer — pick a folder via the system dialog. */
	async function openFileExplorer(): Promise<void> {
		if (disabled || !window.pi) return;
		const dir = await window.pi.selectDirectory();
		if (dir && dir !== cwd) onSelectProject(dir);
	}

	// "/" command palette. Open while the whole draft is a single leading-slash
	// token (e.g. "/pla" or "/skill:design"); closes once the user types a space.
	// ":" is allowed so engine skill commands (`skill:<name>`) stay completable.
	const slashMatch = draft.match(/^\/([\w:-]*)$/);
	const menuOpen = slashMatch !== null;
	const commandQuery = slashMatch?.[1] ?? "";
	const commandItems = useMemo(
		() => (menuOpen ? filterCommands(commandQuery, commands) : []),
		[menuOpen, commandQuery, commands],
	);
	const [commandActive, setCommandActive] = useState(0);

	// Keep the active index in bounds when the filtered set changes.
	useEffect(() => {
		setCommandActive((a) =>
			commandItems.length > 0 ? Math.min(a, commandItems.length - 1) : 0,
		);
	}, [commandItems.length]);

	function selectCommand(cmd: SlashCommand): void {
		// Action commands perform a GUI action and clear the draft, rather than
		// inserting "/name" text for the engine to interpret.
		setDraft("");
		onChange("");
		switch (cmd.action) {
			case "model":
				onOpenModelPicker();
				return;
			case "settings":
				onOpenSettings();
				return;
			case "new":
				onNewSession();
				return;
			case "quit":
				onQuit();
				return;
			case "reload":
				onReload();
				return;
		}
		// Engine commands already carry their invocation name (skills arrive as
		// `skill:<name>`), so inserting `/{name}` is correct for every source.
		const text = `/${cmd.name}`;
		setDraft(text);
		onChange(text);
	}

	/** "D:/a/b/proj" or "D:\\a\\b\\proj" -> "proj"; roots ("/") and plain names stay as-is. */
	function projectName(dir: string): string {
		const trimmed = dir.replace(/[\\/]+$/, "");
		if (!trimmed) return dir;
		const idx = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
		return idx < 0 ? trimmed : trimmed.slice(idx + 1);
	}

	/** "provider/id" -> "id (provider)"; show model name first, provider in brackets. */
	function modelLabel(composite: string): string {
		if (!composite) return "no model";
		const slash = composite.indexOf("/");
		if (slash <= 0) return composite;
		return `${composite.slice(slash + 1)} (${composite.slice(0, slash)})`;
	}

	function handleSend(): void {
		if (!canSend) return;
		const images: ImageContent[] | undefined =
			attachments.length > 0 ? attachments.map(toImageContent) : undefined;
		// While a turn runs, the same gesture steers (queues mid-run guidance)
		// instead of prompting, which would error on a busy engine. Steer is
		// only available when onSteer is wired; otherwise the button is blocked
		// during a run (handled by the disabled state in the toolbar).
		if (running && onSteer) onSteer(draft.trim(), images);
		else onSend(draft.trim(), images);
		setDraft("");
		onChange("");
		setAttachments([]);
	}

	/** Persist the draft back to App once when the editor loses focus. */
	function handleBlur(): void {
		if (draft !== value) onChange(draft);
	}

	/** Intercept pasted images (screenshots, copied image selections) and queue
	 *  them as attachments; plain-text paste falls through to the textarea. */
	function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>): void {
		const items = e.clipboardData?.items;
		if (!items) return;
		const files: File[] = [];
		for (const it of Array.from(items)) {
			if (it.kind === "file" && it.type.startsWith("image/")) {
				const f = it.getAsFile();
				if (f) files.push(f);
			}
		}
		if (files.length === 0) return; // text paste — default behaviour
		e.preventDefault();
		void addFiles(files);
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void {
		if (menuOpen && commandItems.length > 0) {
			if (e.key === "ArrowDown") {
				e.preventDefault();
				setCommandActive((a) => (a + 1) % commandItems.length);
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				setCommandActive(
					(a) => (a - 1 + commandItems.length) % commandItems.length,
				);
			} else if (e.key === "Enter" || e.key === "Tab") {
				e.preventDefault();
				selectCommand(commandItems[commandActive]);
			} else if (e.key === "Escape") {
				e.preventDefault();
				// Clear the leading "/" so the menu closes and the draft is empty.
				setDraft("");
				onChange("");
			}
			return;
		}
		// Enter sends; Shift+Enter inserts a newline (default textarea behaviour).
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			handleSend();
		}
	}

	return (
		<div className="pointer-events-auto bg-gradient-to-t from-ink-950 via-ink-950/95 to-transparent px-4 pt-8 pb-4">
			<div className="relative mx-auto max-w-[760px]">
				{/* Hidden image picker — standard <input type=file> so this works
				    in Electron AND the bare-browser preview (no IPC needed). */}
				<input
					ref={fileInputRef}
					type="file"
					accept="image/*"
					multiple
					className="hidden"
					onChange={(e) => {
						if (e.target.files) void addFiles(e.target.files);
						e.target.value = "";
					}}
				/>
				{/* "/" command palette — floats above the surface (rounded-12 overlay) */}
				<SlashCommandMenu
					open={menuOpen}
					query={commandQuery}
					items={commandItems}
					active={commandActive}
					onActiveChange={setCommandActive}
					onSelect={selectCommand}
				/>

				{/* Surface: rounded-20px. Border brightens to the accent when the
				    draft is non-empty (canSend) — a content-readiness signal that
				    ties the surface to its emerald Send button. The blinking caret
				    remains the focus affordance; this is a separate ready-state. */}
				<div
					className={`rounded-[20px] border bg-ink-850 p-3 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_8px_24px_rgba(0,0,0,0.18)] transition-colors duration-200 ${
						canSend ? "border-accent-500/30" : "border-ink-700"
					}`}
				>
					{/* Attachments preview — image thumbnails queued for the next
					    send. Chips animate only transform/opacity; clearing on send
					    is an instant reset (no exit choreography needed there). */}
					{attachments.length > 0 && (
						<div className="flex flex-wrap gap-1.5 px-2.5 pt-1.5">
							<AnimatePresence initial={false}>
								{attachments.map((a) => (
									<motion.span
										key={a.id}
										initial={reduce ? false : { opacity: 0, scale: 0.8 }}
										animate={{ opacity: 1, scale: 1 }}
										exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
										transition={
											reduce
												? { duration: 0 }
												: SPRINGS.chip
										}
										className="inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-[8px] border border-ink-700 bg-ink-800/80 py-1 pl-1 pr-1.5"
										title={a.name}
									>
										<img
											src={a.dataUrl}
											alt=""
											className="h-7 w-7 shrink-0 rounded-[6px] object-cover"
										/>
										<span className="max-w-[110px] truncate text-[11px] text-ink-300">
											{a.name}
										</span>
										<button
											type="button"
											onClick={() => removeAttachment(a.id)}
											className="shrink-0 rounded p-0.5 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-100"
											aria-label={`Remove ${a.name}`}
										>
											<IconX size={12} />
										</button>
									</motion.span>
								))}
							</AnimatePresence>
						</div>
					)}

					{/* Prompt editor */}
					<textarea
						ref={editorRef}
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						onBlur={handleBlur}
						onPaste={handlePaste}
						placeholder={t("composer_placeholder")}
						rows={Math.min(8, Math.max(1, draft.split("\n").length))}
						className="max-h-56 w-full resize-none bg-transparent px-2.5 pt-1.5 pb-2 text-[14px] leading-relaxed text-ink-200 caret-accent-400 outline-none placeholder:text-ink-600"
						onKeyDown={handleKeyDown}
					/>

					{/* Bottom toolbar (t3code data-chat-composer-footer) */}
					<div className="flex min-w-0 items-center justify-between gap-2 px-1 pt-1.5">
						{/* Left: attach + project selector (ghost controls like t3code ComposerControl) */}
						<div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
							<button
								type="button"
								onClick={() => fileInputRef.current?.click()}
								className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] text-ink-500 transition-all duration-150 hover:bg-ink-700 hover:text-ink-200 active:scale-95"
								title="Attach images (or paste into the editor)"
							>
								<IconPaperclip size={14} />
							</button>
							<div className="mx-1 hidden h-4 w-px shrink-0 bg-ink-700 sm:block" />

							{/* Project (working directory) selector */}
							<button
								ref={projectBtnRef}
								onClick={toggleProjectMenu}
								disabled={disabled}
								className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] text-ink-500 transition-all duration-150 hover:bg-ink-700 hover:text-ink-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
								title="Select project (working directory)"
							>
								<IconFolder size={14} className="text-ink-400" />
								<span className="max-w-[150px] truncate font-mono" title={cwd}>
									{projectName(cwd)}
								</span>
								<IconChevronDown size={12} className="text-ink-600" />
							</button>
						</div>

						{/* Right: model picker + send/stop (floating right) */}
						<div className="flex shrink-0 items-center gap-1.5">
							<button
								onClick={onOpenModelPicker}
								className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] text-ink-500 transition-all duration-150 hover:bg-ink-700 hover:text-ink-200 active:scale-95"
								title="Select model"
							>
								<IconBrain size={14} className="text-ink-400" />
								<span className="max-w-[140px] truncate font-mono">
									{modelLabel(model)}
								</span>
								<IconChevronDown size={12} className="text-ink-600" />
							</button>
							<div className="mx-1 hidden h-4 w-px shrink-0 bg-ink-700 sm:block" />
							{running ? (
								<>
									{/* Steer — queue mid-run guidance without interrupting the
									    turn. Shown only while a turn runs AND there's draft text to
									    send AND steer is wired. Quiet accent variant distinguishes
									    it from a normal Send. */}
									{onSteer && canSend && (
										<button
											onClick={handleSend}
											className="flex h-8 items-center gap-1.5 rounded-md border border-accent-500/40 bg-accent-500/15 px-2.5 text-[12px] font-medium text-accent-200 transition-all duration-150 hover:bg-accent-500/25 active:scale-[0.97]"
											title="Steer — add guidance to this run without interrupting it (Enter)"
										>
											<IconRouteAltLeft size={14} />
											Steer
										</button>
									)}
									<button
										onClick={onStop}
										className="flex h-8 items-center gap-1.5 rounded-md bg-err-500 px-2.5 text-[12px] font-medium text-ink-100 transition-all hover:bg-err-400 active:scale-[0.97]"
										title="Stop"
									>
										<IconSquare size={13} fill="currentColor" />
									</button>
								</>
							) : (
								<button
									disabled={!canSend}
									onClick={handleSend}
									className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-all duration-150 ${
										canSend
											? "bg-accent-500 text-ink-950 hover:bg-accent-400 active:scale-[0.97]"
											: "bg-ink-700 text-ink-500"
									}`}
									title="Send (Enter)"
								>
									Send
									<IconArrowUp size={14} />
								</button>
							)}
						</div>
					</div>
					{/* Project selector popup — fixed so the toolbar's overflow-x-auto can't clip it */}
					<AnimatePresence>
						{projectOpen && projectPos && (
							<>
								{/* Invisible click-outside catcher */}
								<div
									className="fixed inset-0 z-40"
									onClick={() => setProjectOpen(false)}
								/>
								<motion.div
									initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
									animate={{ opacity: 1, y: 0, scale: 1 }}
									exit={
										reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }
									}
									transition={
										reduce
											? { duration: 0 }
											: SPRINGS.glide
									}
									style={{
										left: projectPos.left,
										bottom: window.innerHeight - projectPos.top,
										transformOrigin: "0 100%",
									}}
									className="fixed z-50 w-72 overflow-hidden rounded-[12px] border border-ink-700 bg-ink-900 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.8),0_1px_0_rgba(255,255,255,0.04)_inset]"
								>
									<div className="max-h-56 overflow-y-auto p-1.5">
										<p className="px-2.5 pt-1 pb-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-500">
											Projects
										</p>
										{projects.map((d) => (
											<button
												key={d}
												type="button"
												onClick={() => selectProject(d)}
												className={`flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-ink-800 ${
													d === cwd ? "bg-accent-500/10" : ""
												}`}
											>
												<IconFolder
													size={13}
													className={
														d === cwd
															? "shrink-0 text-accent-400"
															: "shrink-0 text-ink-600"
													}
												/>
												<span className="min-w-0 flex-1">
													<span
														className={`block truncate text-[12px] ${
															d === cwd ? "text-accent-300" : "text-ink-300"
														}`}
													>
														{projectName(d)}
													</span>
													<span className="block truncate font-mono text-[10px] text-ink-600">
														{d}
													</span>
												</span>
												{d === cwd && (
													<span className="shrink-0 text-[10px] text-accent-400/70">
														current
													</span>
												)}
											</button>
										))}
									</div>
									{/* Open File Explorer — system folder picker, pinned at the bottom */}
									<div className="border-t border-ink-700/60 p-1.5">
										<button
											type="button"
											onClick={() => {
												setProjectOpen(false);
												void openFileExplorer();
											}}
											className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[12px] text-ink-400 transition-colors hover:bg-ink-800 hover:text-ink-200"
										>
											<IconFolderOpen
												size={13}
												className="shrink-0 text-ink-500"
											/>
											Open File Explorer
										</button>
									</div>
								</motion.div>
							</>
						)}
					</AnimatePresence>
				</div>
			</div>
		</div>
	);
}

/**
 * Skip re-render during streaming: compare only the props the UI renders.
 * The callbacks are recreated each App render but only read state that
 * changes in lockstep with the compared props (or module/ref state):
 *  - Composer is keyed per tab in App, so a tab switch remounts it with
 *    fresh callbacks;
 *  - `running` is compared, so when a turn settles the composer re-renders
 *    with the current transcript before the user can send/steer;
 *  - `value` is compared, so blur-sync / fork prefill still lands.
 * Ignoring the rest keeps every streaming token from re-rendering the whole
 * composer subtree (same reasoning as SessionSidebar's sidebarEqual).
 */
function composerEqual(prev: Props, next: Props): boolean {
	return (
		prev.value === next.value &&
		prev.commands === next.commands &&
		prev.model === next.model &&
		prev.cwd === next.cwd &&
		prev.recentProjects === next.recentProjects &&
		prev.running === next.running &&
		prev.disabled === next.disabled
	);
}

export const Composer = memo(ComposerInner, composerEqual);
