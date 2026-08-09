/**
 * Pure parser for `git status --porcelain -z` output -> path -> status map.
 * Kept dependency-free (no relative imports) so it's directly testable under
 * Node's --experimental-strip-types runner (extensionless imports don't
 * resolve there). Returns e.g. { "src/a.ts": "M", "b.txt": "??" }.
 */
export function parsePorcelain(raw: string): Record<string, string> {
	const map: Record<string, string> = {};
	const records = raw.split("\0").filter(Boolean);
	for (const rec of records) {
		// XY<SP>PATH (renames/copies have "X -> Y" paths).
		const meta = rec.slice(0, 2);
		const code = (meta[0] === " " ? meta[1] : meta[0]) || meta[0] || "?";
		let path = rec.slice(3);
		if (path.includes(" -> ")) path = path.slice(path.lastIndexOf(" -> ") + 4);
		map[path] = code;
	}
	return map;
}
