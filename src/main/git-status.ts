/**
 * Pure parser for `git status --porcelain -z` output -> path -> status map.
 * Kept dependency-free (no relative imports) so it's directly testable under
 * Node's --experimental-strip-types runner (extensionless imports don't
 * resolve there). Returns e.g. { "src/a.ts": "M", "b.txt": "??" }.
 */
const XY_CODES = new Set(["M", "A", "D", "R", "C", "U", "?", "!", " "]);

export function parsePorcelain(raw: string): Record<string, string> {
	const map: Record<string, string> = {};
	const records = raw.split("\0").filter(Boolean);
	for (const rec of records) {
		// XY<SP>PATH — but in -z mode a rename/copy is TWO records:
		//   "R  <new path>\0<old path>\0"
		// The second record is a bare path with no XY prefix; skipping it keeps
		// the destination only (and stops "a.txt" being misread as code "a").
		// The " -> " rewrite is a defensive fallback for LF-style input.
		if (
			rec.length < 4 ||
			rec[2] !== " " ||
			!XY_CODES.has(rec[0]) ||
			!XY_CODES.has(rec[1])
		) {
			continue;
		}
		const meta = rec.slice(0, 2);
		const code = (meta[0] === " " ? meta[1] : meta[0]) || meta[0] || "?";
		let path = rec.slice(3);
		if (path.includes(" -> ")) path = path.slice(path.lastIndexOf(" -> ") + 4);
		map[path] = code;
	}
	return map;
}
