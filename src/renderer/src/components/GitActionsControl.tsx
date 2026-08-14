import { useCallback, useEffect, useRef, useState } from "react";
import {
	IconGitBranch,
	IconChevronDown,
	IconGitCommit,
	IconCloudUpload,
	IconCloudDownload,
	IconGitPullRequest,
	IconSparkles,
	IconX,
	IconLoader2,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SPRINGS } from "../motionTokens";
import { useEscapeClose } from "./useEscapeClose";
import {
	canCommit,
	canPush,
	canOpenPr,
	type GitInfo,
} from "../gitActionsLogic";

const REFRESH_DEBOUNCE_MS = 250;

/**
 * Header git control — t3code GitActionsControl pattern pared to pi-plus:
 * a branch button opening a menu of commit/push/pull/create-branch/open-pr.
 * Disabled items carry a hover reason. All git work happens in main via
 * window.pi.gitRun; state refreshes on mount, window focus (debounced),
 * and after every successful action.
 */
export function GitActionsControl(): React.JSX.Element {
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
		// Refresh 250ms after the window regains focus (debounced by the
		// timeout itself — a burst of focus events just re-schedules).
		const onFocus = () => {
			setTimeout(() => void refresh(), REFRESH_DEBOUNCE_MS);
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
		if (res.ok) {
			if (res.message) setMessage(res.message);
		} else {
			setError(res.error ?? "Failed to generate commit message");
		}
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
		<div ref={menuRef} className="relative mr-1">
			<button
				onClick={() => setMenuOpen((v) => !v)}
				disabled={notRepo}
				className="flex h-7 items-center gap-1 rounded-md border border-ink-700/60 bg-ink-850 px-2 text-[11px] font-mono text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
				title={notRepo ? "Not a git repository" : "Git actions"}
			>
				<IconGitBranch size={13} className="text-accent-400" />
				<span className="max-w-28 truncate">{branch}</span>
				<IconChevronDown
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
								: SPRINGS.pop
						}
						style={{ transformOrigin: "0 0" }}
							className="surface-popover absolute top-full right-0 z-50 mt-1 w-56 overflow-hidden py-1"
					>
						{error && (
							<p className="mx-2 mb-1 rounded-md bg-err-500/10 px-2 py-1 text-[11px] text-err-400">
								{error}
							</p>
						)}
						<MenuItem
							icon={<IconGitCommit size={13} />}
							label="Commit…"
							disabledReason={commitReason}
							onClick={() => void openCommit()}
						/>
						<MenuItem
							icon={<IconCloudUpload size={13} />}
							label="Push"
							disabledReason={pushReason}
							onClick={() => void run("push")}
						/>
						<MenuItem
							icon={<IconCloudDownload size={13} />}
							label="Pull"
							onClick={() => void run("pull")}
						/>
						<MenuItem
							icon={<IconGitBranch size={13} />}
							label="Create Branch…"
							disabledReason={notRepo ? "Not a git repository" : null}
							onClick={() => {
								setMenuOpen(false);
								setBranchOpen(true);
							}}
						/>
						<MenuItem
							icon={<IconGitPullRequest size={13} />}
							label="Open PR"
							disabledReason={prReason}
							onClick={() => {
								void (async () => {
									const res = await window.pi?.gitOpenPr();
									if (res && !res.ok)
										setError(res.error ?? "PR creation failed");
								})();
							}}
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
										<IconLoader2 size={12} className="animate-spin" />
									) : (
										<IconSparkles size={12} />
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
								className="h-20 resize-none rounded-md border border-ink-700 bg-ink-950 px-3 py-2 font-mono text-[12px] text-ink-200 outline-none placeholder:text-ink-600"
							/>
							{error && <p className="text-[11px] text-err-400">{error}</p>}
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
						: SPRINGS.pop
				}
					role="dialog"
					aria-modal="true"
					aria-labelledby="git-dialog-title"
					className="surface-dialog flex w-full max-w-md flex-col gap-3 p-4"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="flex items-center justify-between">
						<h2 id="git-dialog-title" className="text-[13px] font-medium text-ink-100">{title}</h2>
					<button
						onClick={onClose}
						className="flex h-6 w-6 items-center justify-center rounded text-ink-500 hover:bg-ink-700 hover:text-ink-200"
					>
						<IconX size={14} />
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
				className="h-8 rounded-md border border-ink-700 bg-ink-950 px-3 font-mono text-[12px] text-ink-200 outline-none placeholder:text-ink-600"
			/>
			{error && <p className="text-[11px] text-err-400">{error}</p>}
		</Dialog>
	);
}
