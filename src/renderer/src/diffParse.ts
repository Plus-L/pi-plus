/**
 * Pure unified-diff parser (no JSX, so `test_diff.ts` can run it under the
 * node --experimental-strip-types runner).
 */

export type DiffRow =
	| { kind: "file"; text: string }
	| { kind: "meta"; text: string }
	| { kind: "hunk"; text: string; oldStart: number; newStart: number }
	| { kind: "add"; text: string; oldNo: null; newNo: number }
	| { kind: "del"; text: string; oldNo: number; newNo: null }
	| { kind: "ctx"; text: string; oldNo: number; newNo: number };

/** Parse unified-diff text into renderable rows with line numbers. */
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
			// File-level lines: diff --git / index / --- / +++ / new file mode…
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
			// "\ No newline at end of file" / trailing empty line.
			rows.push({ kind: "meta", text: line });
		}
	}
	return rows;
}
