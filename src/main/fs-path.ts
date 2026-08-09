import { join, resolve, relative, isAbsolute } from "node:path";

/**
 * Path-traversal guard for project-scoped filesystem access.
 *
 * Resolves `p` (relative to `root`, or already-absolute) and returns the
 * absolute path iff it stays inside `root`. Returns null when the path
 * escapes the root (e.g. `../secret`) or names the root itself. Pure and
 * electron-free so it can be unit-tested directly.
 */
export function resolveWithinRoot(root: string, p: string): string | null {
	if (!root) return null;
	const abs = isAbsolute(p) ? p : resolve(root, p);
	const rel = relative(root, abs);
	// Must stay within root (no .. escaping). The root itself is NOT a valid
	// file target (a file op on the project dir is meaningless), so block it.
	if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
	return abs;
}

/**
 * Join-based variant used for directory resolution (listDir), where the root
 * itself is a valid target (listing the project root). Returns the resolved
 * absolute path or null when the path escapes the root.
 */
export function joinWithinRoot(root: string, p: string): string | null {
	if (!root) return null;
	const abs = join(root, p);
	const rel = relative(root, abs);
	if (rel.startsWith("..") || isAbsolute(rel)) return null;
	return abs;
}
