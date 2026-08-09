/**
 * Pure unified-diff parser (no JSX, so `test_diff.ts` can run it under the
 * node --experimental-strip-types runner).
 *
 * After parsing the structural rows, a post-pass pairs consecutive del/add
 * lines and computes a lightweight word-level inline diff (common
 * prefix/suffix on whitespace-split tokens) so the renderer can emphasize
 * just the changed words — the GitHub/hermes inline-highlight look.
 */

export type Seg = { t: string; e: boolean };

export type DiffRow =
	| { kind: "file"; text: string }
	| { kind: "meta"; text: string }
	| { kind: "hunk"; text: string; oldStart: number; newStart: number }
	| { kind: "add"; text: string; oldNo: null; newNo: number; segs?: Seg[] }
	| { kind: "del"; text: string; oldNo: number; newNo: null; segs?: Seg[] }
	| { kind: "ctx"; text: string; oldNo: number; newNo: number };

/** Split on whitespace boundaries, keeping the whitespace tokens. */
function tokenize(s: string): string[] {
	return s.split(/(\s+)/).filter(Boolean);
}

/**
 * Word-level inline diff via common-prefix / common-suffix on tokens.
 * O(n), pragmatic — handles single-word edits (the common case in code)
 * cleanly; multi-word edits highlight the whole changed region.
 */
export function inlineDiff(
	oldStr: string,
	newStr: string,
): { oldSegs: Seg[]; newSegs: Seg[] } {
	const ot = tokenize(oldStr);
	const nt = tokenize(newStr);

	let prefix = 0;
	while (
		prefix < ot.length &&
		prefix < nt.length &&
		ot[prefix] === nt[prefix]
	) {
		prefix++;
	}

	let suffix = 0;
	while (
		suffix < ot.length - prefix &&
		suffix < nt.length - prefix &&
		ot[ot.length - 1 - suffix] === nt[nt.length - 1 - suffix]
	) {
		suffix++;
	}

	const mkSegs = (
		tokens: string[],
		emphStart: number,
		emphEnd: number,
	): Seg[] => tokens.map((t, i) => ({ t, e: i >= emphStart && i < emphEnd }));

	return {
		oldSegs: mkSegs(ot, prefix, ot.length - suffix),
		newSegs: mkSegs(nt, prefix, nt.length - suffix),
	};
}

/** Parse unified-diff text into renderable rows with line numbers + inline segments. */
export function parseDiff(raw: string): DiffRow[] {
	const rows: DiffRow[] = [];
	let oldNo = 0;
	let newNo = 0;
	let inHunk = false;
	for (const line of raw.split("\n")) {
		if (line.startsWith("@@")) {
			const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
			oldNo = m ? Number(m[1]) : 0;
			newNo = m ? Number(m[2]) : 0;
			inHunk = true;
			rows.push({ kind: "hunk", text: line, oldStart: oldNo, newStart: newNo });
			continue;
		}
		if (!inHunk) {
			rows.push({
				kind:
					line.startsWith("diff --git") ||
					line.startsWith("index ") ||
					line.startsWith("new file") ||
					line.startsWith("deleted file") ||
					line.startsWith("similarity") ||
					line.startsWith("rename") ||
					line.startsWith("---") ||
					line.startsWith("+++")
						? "file"
						: "meta",
				text: line,
			});
			continue;
		}
		if (line.startsWith("+")) {
			rows.push({
				kind: "add",
				text: line.slice(1),
				oldNo: null,
				newNo: newNo++,
			});
		} else if (line.startsWith("-")) {
			rows.push({
				kind: "del",
				text: line.slice(1),
				oldNo: oldNo++,
				newNo: null,
			});
		} else if (line.startsWith(" ")) {
			rows.push({
				kind: "ctx",
				text: line.slice(1),
				oldNo: oldNo++,
				newNo: newNo++,
			});
		} else {
			rows.push({ kind: "meta", text: line });
		}
	}

	// Post-pass: pair consecutive del/add groups for word-level inline diff.
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].kind !== "del") continue;
		let j = i;
		const delIdx: number[] = [];
		while (j < rows.length && rows[j].kind === "del") {
			delIdx.push(j);
			j++;
		}
		const addIdx: number[] = [];
		while (j < rows.length && rows[j].kind === "add") {
			addIdx.push(j);
			j++;
		}
		const pairs = Math.min(delIdx.length, addIdx.length);
		for (let k = 0; k < pairs; k++) {
			const del = rows[delIdx[k]!] as Extract<DiffRow, { kind: "del" }>;
			const add = rows[addIdx[k]!] as Extract<DiffRow, { kind: "add" }>;
			const { oldSegs, newSegs } = inlineDiff(del.text, add.text);
			del.segs = oldSegs;
			add.segs = newSegs;
		}
		i = j - 1;
	}

	return rows;
}
