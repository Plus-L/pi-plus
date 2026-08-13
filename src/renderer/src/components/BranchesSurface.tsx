import { useCallback, useEffect, useMemo, useState } from "react";
import {
	IconRefresh,
	IconGitBranch,
	IconCopy,
	IconRouteAltLeft,
	IconChevronRight,
	IconGitFork,
	IconMinimize,
	IconBolt,
	IconMessage2,
} from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import type { SessionTreeNode } from "../env";

interface Props {
	/** Clone the current branch (pi clone). */
	onClone: () => void;
	/** Open the fork picker (fork from any past message). */
	onFork: () => void;
	/** Bumped by App when the tree should refresh (after fork/clone/turn). */
	refreshKey: number;
}

/** Compact label for a session entry, by type. Mirrors the variety pi stores. */
function entryLabel(entry: SessionTreeNode["entry"]): string {
	switch (entry.type) {
		case "message": {
			const role = entry.message?.role ?? "?";
			const text = textOf(entry.message?.content);
			const preview = text.trim().replace(/\s+/g, " ").slice(0, 48);
			return preview ? `${role}: ${preview}` : `${role}`;
		}
		case "compaction":
			return "Compacted context";
		case "branch_summary":
			return "Branch summary";
		case "thinking_level_change":
			return `Thinking → ${entry.thinkingLevel ?? "?"}`;
		case "model_change":
			return `Model → ${entry.provider ?? "?"}/${entry.modelId ?? "?"}`;
		case "label":
			return "Label";
		case "session_info":
			return "Session info";
		case "custom":
		case "custom_message":
			return "Extension entry";
		default:
			return entry.type;
	}
}

/** Extract a text preview from a loosely-typed message content. */
function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content
			.map((b) => {
				if (!b || typeof b !== "object") return "";
				const block = b as { type?: string; text?: string };
				return block.type === "text" && typeof block.text === "string"
					? block.text
					: "";
			})
			.join("");
	}
	return "";
}

/** Icon for an entry type, shown beside its label in the tree. */
function entryIcon(type: string): React.JSX.Element {
	switch (type) {
		case "message":
			return <IconMessage2 size={11} className="shrink-0 text-ink-600" />;
		case "compaction":
		case "branch_summary":
			return <IconMinimize size={11} className="shrink-0 text-ink-600" />;
		case "model_change":
		case "thinking_level_change":
			return <IconBolt size={11} className="shrink-0 text-ink-600" />;
		default:
			return <IconBolt size={11} className="shrink-0 text-ink-600" />;
	}
}

export function BranchesSurface({
	onClone,
	onFork,
	refreshKey,
}: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	const [tree, setTree] = useState<SessionTreeNode[]>([]);
	const [leafId, setLeafId] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	// Expanded entry ids — defaults to the path from root to the current leaf so
	// the active branch is visible on load. Toggled by clicking branch points.
	const [expanded, setExpanded] = useState<Set<string>>(new Set());

	const fetchTree = useCallback(async () => {
		if (!window.pi) {
			setLoading(false);
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const r = (await window.pi.getTree()) as {
				tree: SessionTreeNode[];
				leafId: string | null;
			} | null;
			if (!r) {
				setTree([]);
				setLeafId(null);
			} else {
				setTree(r.tree);
				setLeafId(r.leafId);
				// Auto-expand the path to the current leaf so the active branch
				// is visible without manual unfolding (only nodes with children
				// matter as branch points).
				if (r.leafId) {
					const path = pathToLeaf(r.tree, r.leafId);
					if (path) {
						setExpanded(
							(prev) =>
								new Set([...prev, ...path.filter((id) => id !== r.leafId)]),
						);
					}
				}
			}
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void fetchTree();
	}, [fetchTree, refreshKey]);

	function toggle(id: string): void {
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}

	function renderNode(
		node: SessionTreeNode,
		depth: number,
	): React.JSX.Element {
		const hasChildren = node.children.length > 0;
		const isOpen = expanded.has(node.entry.id);
		const isLeaf = node.entry.id === leafId;
		const isMessage = node.entry.type === "message";
		return (
			<div key={node.entry.id}>
				<div
					className={`group flex items-center gap-1.5 rounded px-2 py-1 text-left text-[12px] transition-colors ${
						isLeaf ? "bg-accent-500/10" : "hover:bg-ink-700/40"
					}`}
					style={{ paddingLeft: 6 + depth * 14 }}
					title={entryLabel(node.entry)}
				>
					{hasChildren ? (
						<button
							onClick={() => toggle(node.entry.id)}
							className="shrink-0 text-ink-600 hover:text-ink-300"
							aria-label={isOpen ? "Collapse" : "Expand"}
						>
							<IconChevronRight
								size={11}
								className={`transition-transform ${isOpen ? "rotate-90" : ""}`}
							/>
						</button>
					) : (
						<span className="w-[11px] shrink-0" />
					)}
					{entryIcon(node.entry.type)}
					<span
						className={`truncate ${isLeaf ? "text-accent-200" : isMessage ? "text-ink-300" : "text-ink-500"}`}
					>
						{entryLabel(node.entry)}
					</span>
					{/* Current-leaf marker — a small accent dot beside the active tip. */}
					{isLeaf && (
						<span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] text-accent-400">
							<IconGitBranch size={10} />
							current
						</span>
					)}
				</div>
				{isOpen &&
					node.children.map((c) => renderNode(c, depth + 1))}
			</div>
		);
	}

	const nodeCount = useMemo(() => countNodes(tree), [tree]);

	return (
		<div className="flex h-full min-h-0 flex-col">
			{/* Toolbar */}
			<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
				<IconGitBranch size={13} className="shrink-0 text-ink-500" />
				<span className="text-[12px] text-ink-300">
					{nodeCount > 0 ? `${nodeCount} entries` : "Branches"}
				</span>
				<button
					onClick={() => void fetchTree()}
					disabled={loading}
					className="ml-auto rounded p-1 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200 disabled:opacity-40"
					title="Refresh branch tree"
					aria-label="Refresh"
				>
					<IconRefresh
						size={13}
						className={loading && !reduce ? "animate-spin" : ""}
					/>
				</button>
			</div>

			{/* Actions row */}
			<div className="flex gap-1.5 border-b border-ink-700/50 p-2">
				<button
					onClick={onClone}
					className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-ink-700 bg-ink-850 px-2 py-1.5 text-[11px] text-ink-200 transition-colors hover:border-ink-600 hover:bg-ink-800 active:scale-[0.98]"
					title="Duplicate the current branch at this position"
				>
					<IconCopy size={12} />
					Clone
				</button>
				<button
					onClick={onFork}
					className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-accent-500/30 bg-accent-500/10 px-2 py-1.5 text-[11px] text-accent-200 transition-colors hover:bg-accent-500/20 active:scale-[0.98]"
					title="Branch from any previous message"
				>
					<IconGitFork size={12} />
					Fork
				</button>
			</div>

			{/* Body */}
			{error ? (
				<div className="px-3 py-2 text-[11px] text-err-400">{error}</div>
			) : loading && tree.length === 0 ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
					<IconGitBranch size={24} className="animate-pulse text-ink-700" />
					<div className="text-[12px] text-ink-500">Loading branches…</div>
				</div>
			) : tree.length === 0 ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
					<IconRouteAltLeft size={24} className="text-ink-700" />
					<div className="text-[12px] text-ink-500">No session yet</div>
					<div className="max-w-[260px] text-[11px] text-ink-600">
						Send a prompt to start a session. Its branch tree appears here.
					</div>
				</div>
			) : (
				<div className="min-h-0 flex-1 overflow-auto p-1.5">
					{tree.map((n) => renderNode(n, 0))}
				</div>
			)}
		</div>
	);
}

/** Total entry count across the tree (for the toolbar summary). */
function countNodes(nodes: SessionTreeNode[]): number {
	let n = 0;
	for (const node of nodes) {
		n += 1;
		if (node.children.length > 0) n += countNodes(node.children);
	}
	return n;
}

/** Walk the tree to collect the ancestor ids leading to `targetLeaf`
 *  (inclusive). Returns null if the leaf isn't reachable. */
function pathToLeaf(
	nodes: SessionTreeNode[],
	target: string,
): string[] | null {
	for (const n of nodes) {
		if (n.entry.id === target) return [n.entry.id];
		if (n.children.length > 0) {
			const sub = pathToLeaf(n.children, target);
			if (sub) return [n.entry.id, ...sub];
		}
	}
	return null;
}
