import type { SessionEntry } from "./env";

/**
 * Session-entry path logic (renderer-side mirror of pi-core's
 * SessionManager.getBranch + buildContextEntries).
 *
 * pi's `getEntries` RPC returns ALL stored entries in storage order — every
 * branch ever taken, abandoned ones included — plus the current leaf id.
 * Storage-order slicing (`since`) is therefore unsafe for rebuilds around a
 * fork (branches share one storage array), so the renderer computes the
 * visible thread itself: walk the parentId chain from the leaf, then apply
 * pi's compaction rule so the rendered thread matches what the agent's
 * context actually contains.
 *
 * Pure functions — exercised by tests/test_session_entries.ts.
 */

/** The visible branch: root → leaf path for the given leaf (or the whole
 *  set's leaf). Includes ALL entry types (messages, compaction, model
 *  changes…). Mirrors SessionManager.getBranch. */
export function visiblePath(
	entries: SessionEntry[],
	leafId: string | null,
): SessionEntry[] {
	const byId = new Map(entries.map((e) => [e.id, e]));
	const path: SessionEntry[] = [];
	let current = leafId ? byId.get(leafId) : undefined;
	while (current) {
		path.push(current);
		current = current.parentId ? byId.get(current.parentId) : undefined;
	}
	return path.reverse();
}

/** The context path: the visible branch with pi's compaction rule applied —
 *  the latest compaction entry is kept, then only entries from its
 *  firstKeptEntryId onward (older summarized entries are omitted).
 *  Mirrors buildContextEntries. */
export function contextPath(
	entries: SessionEntry[],
	leafId: string | null,
): SessionEntry[] {
	const path = visiblePath(entries, leafId);
	let compaction: SessionEntry | null = null;
	for (const entry of path) {
		if (entry.type === "compaction") compaction = entry;
	}
	if (!compaction) return path;
	const compactionIdx = path.findIndex((e) => e.id === compaction!.id);
	if (compactionIdx < 0) return path;
	const out: SessionEntry[] = [compaction];
	let foundFirstKept = false;
	for (let i = 0; i < compactionIdx; i++) {
		const entry = path[i];
		if (entry.id === compaction!.firstKeptEntryId) foundFirstKept = true;
		if (foundFirstKept) out.push(entry);
	}
	out.push(...path.slice(compactionIdx + 1));
	return out;
}
