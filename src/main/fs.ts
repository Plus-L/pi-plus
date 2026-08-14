import { ipcMain } from "electron";
import {
	readFileSync,
	readdirSync,
	statSync,
	writeFileSync,
	mkdirSync,
} from "node:fs";
import type { Dirent } from "node:fs";
import { join, relative, dirname } from "node:path";
import { joinWithinRoot } from "./fs-path";

/**
 * Filesystem access for the Files surface, rooted at the agent's cwd.
 *
 * Security: every path is resolved against `root` and must stay inside it
 * (path-traversal guard). The renderer only ever sends paths it obtained from
 * `listDir`, so traversal here is defense-in-depth against a compromised
 * renderer or a hand-typed path.
 */

let root: string | null = null;

export function setFsRoot(cwd: string | null): void {
	root = cwd;
}

export type FsEntry = {
	name: string;
	path: string;
	type: "file" | "dir";
};

/** Cap on single-file preview reads — a huge file must not be slurped into
 *  main's memory (the Files surface only previews source files). */
const MAX_READ_BYTES = 5 * 1024 * 1024;

/** List a directory's entries (relative to root), or null if invalid. */
function listDir(
	p: string,
):
	| { ok: true; root: string; entries: FsEntry[] }
	| { ok: false; error: string } {
	if (!root) return { ok: false, error: "No project loaded" };
	const abs = joinWithinRoot(root, p) ?? root;
	let dirents: Dirent[];
	try {
		dirents = readdirSync(abs, { withFileTypes: true });
	} catch (e) {
		return { ok: false, error: e instanceof Error ? e.message : String(e) };
	}
	const entries: FsEntry[] = [];
	for (const d of dirents) {
		const full = join(abs, d.name);
		let type: "file" | "dir";
		if (d.isSymbolicLink()) {
			// readdir metadata can't classify a symlink — follow it (and skip
			// broken links) exactly like the old per-entry stat did.
			try {
				type = statSync(full).isDirectory() ? "dir" : "file";
			} catch {
				continue;
			}
		} else {
			type = d.isDirectory() ? "dir" : "file";
		}
		entries.push({ name: d.name, path: relative(root, full), type });
	}
	entries.sort((a, b) =>
		a.type === b.type
			? a.name.localeCompare(b.name)
			: a.type === "dir"
				? -1
				: 1,
	);
	return { ok: true, root, entries };
}

export function registerFsIpc(): void {
	ipcMain.handle("fs:listDir", (_e, p: string) => listDir(p));

	ipcMain.handle("fs:readFile", (_e, p: string) => {
		const abs = joinWithinRoot(root ?? "", p);
		if (!abs) return { ok: false as const, error: "Path outside project" };
		try {
			const st = statSync(abs);
			if (st.size > MAX_READ_BYTES)
				return {
					ok: false as const,
					error: "File too large to preview (>5 MB)",
				};
			return { ok: true as const, content: readFileSync(abs, "utf8") };
		} catch (e) {
			return {
				ok: false as const,
				error: e instanceof Error ? e.message : String(e),
			};
		}
	});

	ipcMain.handle("fs:writeFile", (_e, p: string, content: string) => {
		const abs = joinWithinRoot(root ?? "", p);
		if (!abs) return { ok: false as const, error: "Path outside project" };
		try {
			mkdirSync(dirname(abs), { recursive: true });
			writeFileSync(abs, content, "utf8");
			return { ok: true as const };
		} catch (e) {
			return {
				ok: false as const,
				error: e instanceof Error ? e.message : String(e),
			};
		}
	});

	// Set the root whenever the agent (re)starts.
	ipcMain.handle("fs:setRoot", (_e, cwd: string) => {
		setFsRoot(cwd);
		return { ok: true as const };
	});
}
