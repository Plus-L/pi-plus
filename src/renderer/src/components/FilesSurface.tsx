import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	IconFolder,
	IconFolderOpen,
	IconChevronRight,
	IconRefresh,
} from "@tabler/icons-react";
import { FileIcon } from "./fileIcons";
import { highlight } from "./highlight";

/**
 * Files surface: a real directory-tree browser rooted at the agent's cwd.
 * Expand folders, click a file to open it in a read/edit pane. All fs
 * operations go through window.pi (IPC -> main, path-traversal guarded).
 *
 * t3code-aligned touches: per-language file icons, git-status badges
 * (M/A/D/??) on each entry, and syntax-highlighted file preview. Highlighting
 * is memoized on [content, name] so it never re-runs on unrelated renders.
 */

interface TreeNode {
	name: string;
	path: string;
	type: "file" | "dir";
	children?: TreeNode[];
}

type Loaded = Map<string, TreeNode[]>;

const ICON_SIZE = 14;

function dirIcon(open: boolean): React.JSX.Element {
	return open ? (
		<IconFolderOpen size={ICON_SIZE} className="shrink-0 text-accent-500" />
	) : (
		<IconFolder size={ICON_SIZE} className="shrink-0 text-ink-500" />
	);
}

/** Git status letter -> small badge. Keeps ONE semantic color per status. */
function StatusBadge({ code }: { code: string }): React.JSX.Element | null {
	const map: Record<string, { label: string; cls: string }> = {
		M: { label: "M", cls: "bg-accent-500/15 text-accent-300" },
		A: { label: "A", cls: "bg-info-400/15 text-info-400" },
		D: { label: "D", cls: "bg-err-500/15 text-err-400" },
		R: { label: "R", cls: "bg-accent-500/15 text-accent-300" },
		C: { label: "C", cls: "bg-accent-500/15 text-accent-300" },
		"?": { label: "U", cls: "bg-ink-600/40 text-ink-400" },
	};
	const s = map[code];
	if (!s) return null;
	return (
		<span
			className={`ml-1 inline-flex h-[14px] min-w-[14px] items-center justify-center rounded px-0.5 font-mono text-[9px] font-semibold leading-none ${s.cls}`}
		>
			{s.label}
		</span>
	);
}

export function FilesSurface(): React.JSX.Element {
	const [tree, setTree] = useState<TreeNode[]>([]);
	const [loaded, setLoaded] = useState<Loaded>(new Map());
	const [expanded, setExpanded] = useState<Set<string>>(new Set());
	const [openFile, setOpenFile] = useState<string | null>(null);
	const [content, setContent] = useState("");
	const [draft, setDraft] = useState("");
	const [editing, setEditing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [gitStatus, setGitStatus] = useState<Record<string, string>>({});
	// Request token for file opens: a fast switch between files must not let a
	// late response overwrite the currently viewed file with stale content.
	const openSeqRef = useRef(0);

	const loadDir = useCallback(async (path: string): Promise<TreeNode[]> => {
		if (!window.pi) return [];
		const res = await window.pi.fsListDir(path);
		if (!res.ok) return [];
		return res.entries.map((e) => ({
			name: e.name,
			path: e.path,
			type: e.type,
		}));
	}, []);

	const fetchGit = useCallback(async () => {
		if (!window.pi) return;
		const res = await window.pi.gitStatus();
		if (res.ok && res.status) setGitStatus(res.status);
		else setGitStatus({});
	}, []);

	const refresh = useCallback(async () => {
		if (!window.pi) return;
		const res = await window.pi.fsListDir("");
		if (!res.ok) {
			setError(res.error);
			return;
		}
		setTree(
			res.entries.map((e) => ({ name: e.name, path: e.path, type: e.type })),
		);
		// A refresh re-reads the tree; drop lazily-loaded children and their
		// expansion state so re-expanding a folder shows current content
		// instead of a stale snapshot from before the refresh.
		setLoaded(new Map());
		setExpanded(new Set());
		setError(null);
		void fetchGit();
	}, [fetchGit]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	// Header git actions (commit etc.) notify via this event to stay in sync.
	useEffect(() => {
		const h = () => void fetchGit();
		window.addEventListener("pi-plus:git-changed", h);
		return () => window.removeEventListener("pi-plus:git-changed", h);
	}, [fetchGit]);

	async function toggleDir(node: TreeNode): Promise<void> {
		if (expanded.has(node.path)) {
			const next = new Set(expanded);
			next.delete(node.path);
			setExpanded(next);
			return;
		}
		const next = new Set(expanded);
		next.add(node.path);
		setExpanded(next);
		if (!loaded.has(node.path)) {
			const children = await loadDir(node.path);
			setLoaded((m) => {
				const n = new Map(m);
				n.set(node.path, children);
				return n;
			});
		}
	}

	async function open(node: TreeNode): Promise<void> {
		if (node.type === "dir") {
			void toggleDir(node);
			return;
		}
		if (!window.pi) return;
		const seq = ++openSeqRef.current;
		const res = await window.pi.fsReadFile(node.path);
		if (seq !== openSeqRef.current) return; // superseded by a newer open
		if (!res.ok) {
			setError(res.error);
			return;
		}
		setOpenFile(node.path);
		setContent(res.content);
		setDraft(res.content);
		setEditing(false);
		setError(null);
	}

	function save(): void {
		if (!openFile || !window.pi) return;
		void window.pi
			.fsWriteFile(openFile, draft)
			.then((res) => {
				if (!res.ok) setError(res.error);
				else {
					setContent(draft);
					setEditing(false);
					void fetchGit(); // status may change after an edit
				}
			})
			.catch(() => setError("Write failed"));
	}

	// Highlight only when not editing; memoized on [content, name] — never per-render.
	const highlighted = useMemo(
		() => (openFile && !editing ? highlight(content, openFile) : ""),
		[openFile, content, editing],
	);

	function renderNode(node: TreeNode, depth: number): React.JSX.Element {
		const isOpen = expanded.has(node.path);
		const children = node.type === "dir" ? loaded.get(node.path) : undefined;
		const status = gitStatus[node.path];
		return (
			<div key={node.path}>
				<button
					onClick={() => void open(node)}
					className={`group flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[12px] transition-colors hover:bg-ink-700/40 ${
						openFile === node.path
							? "bg-accent-500/10 text-accent-200"
							: "text-ink-300"
					}`}
					style={{ paddingLeft: 8 + depth * 14 }}
					title={node.path}
				>
					{node.type === "dir" ? (
						<>
							<IconChevronRight
								size={11}
								className={`shrink-0 text-ink-600 transition-transform ${
									isOpen ? "rotate-90" : ""
								}`}
							/>
							{dirIcon(isOpen)}
						</>
					) : (
						<>
							<span className="w-[11px] shrink-0" />
							{node.type === "file" && (
								<FileIcon
									name={node.name}
									size={ICON_SIZE}
									className="shrink-0"
								/>
							)}
						</>
					)}
					<span className="truncate">{node.name}</span>
					{status && <StatusBadge code={status} />}
				</button>
				{isOpen &&
					(children ? (
						children.map((c) => renderNode(c, depth + 1))
					) : (
						<div
							className="text-[11px] text-ink-600"
							style={{ paddingLeft: 8 + (depth + 1) * 14 }}
						>
							loading…
						</div>
					))}
			</div>
		);
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			{/* Toolbar */}
			<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
				<span className="flex-1 truncate font-mono text-[11px] text-ink-500">
					project root
				</span>
				<button
					onClick={() => void refresh()}
					className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Refresh"
				>
					<IconRefresh size={13} />
				</button>
			</div>

			{error && (
				<div className="px-3 py-2 text-[11px] text-err-400">{error}</div>
			)}

			{openFile ? (
				/* Editor pane */
				<div className="flex min-h-0 flex-1 flex-col">
					<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
						<span className="flex-1 truncate font-mono text-[11px] text-ink-300">
							{openFile}
						</span>
						{editing ? (
							<>
								<button
									onClick={save}
									className="rounded bg-accent-500/20 px-2 py-0.5 text-[11px] text-accent-200 transition-colors hover:bg-accent-500/30"
								>
									Save
								</button>
								<button
									onClick={() => {
										setDraft(content);
										setEditing(false);
									}}
									className="rounded px-2 py-0.5 text-[11px] text-ink-500 transition-colors hover:text-ink-300"
								>
									Cancel
								</button>
							</>
						) : (
							<button
								onClick={() => setEditing(true)}
								className="rounded px-2 py-0.5 text-[11px] text-ink-500 transition-colors hover:text-ink-300"
							>
								Edit
							</button>
						)}
						<button
							onClick={() => setOpenFile(null)}
							className="rounded p-0.5 text-ink-500 transition-colors hover:text-ink-300"
							title="Close file"
						>
							✕
						</button>
					</div>
					{editing ? (
						<textarea
							value={draft}
							onChange={(e) => setDraft(e.target.value)}
							spellCheck={false}
							className="min-h-0 flex-1 resize-none bg-ink-950 p-3 font-mono text-[12px] leading-relaxed text-ink-200 outline-none"
						/>
					) : (
						<pre
							className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[12px] leading-relaxed"
							dangerouslySetInnerHTML={{ __html: highlighted }}
						/>
					)}
				</div>
			) : (
				/* Tree */
				<div className="min-h-0 flex-1 overflow-auto p-2">
					{tree.length === 0 && (
						<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
							<IconFolder size={24} className="text-ink-700" />
							<div className="text-[12px] text-ink-500">
								{error ?? "No project loaded"}
							</div>
							<div className="max-w-[260px] text-[11px] text-ink-600">
								Start an agent session to browse its working directory.
							</div>
						</div>
					)}
					{tree.map((n) => renderNode(n, 0))}
				</div>
			)}
		</div>
	);
}
