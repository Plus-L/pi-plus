import hljs from "highlight.js";

/**
 * Syntax highlighting for the Files editor. Wraps highlight.js (already a
 * dependency via rehype-highlight). Memoized upstream — call inside useMemo
 * keyed on [content, ext]; never on every render.
 *
 * Token colors come from the themed `.hljs-*` rules in styles.css (CSS vars,
 * so they adapt to every data-theme). Falls back to plain (escaped) text when
 * the language isn't known so the editor never shows raw HTML.
 */

/** Best highlight.js alias for a filename's extension. */
export function hljsLanguage(name: string): string | null {
	const dot = name.lastIndexOf(".");
	const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
	const byExt: Record<string, string> = {
		ts: "typescript",
		tsx: "typescript",
		js: "javascript",
		jsx: "javascript",
		mjs: "javascript",
		cjs: "javascript",
		json: "json",
		jsonc: "json",
		css: "css",
		scss: "scss",
		less: "less",
		html: "xml",
		htm: "xml",
		xml: "xml",
		svg: "xml",
		vue: "xml",
		md: "markdown",
		markdown: "markdown",
		sh: "bash",
		bash: "bash",
		zsh: "bash",
		py: "python",
		pyw: "python",
		rb: "ruby",
		go: "go",
		rs: "rust",
		java: "java",
		kt: "kotlin",
		swift: "swift",
		php: "php",
		c: "c",
		h: "c",
		cs: "csharp",
		cpp: "cpp",
		cc: "cpp",
		hpp: "cpp",
		sql: "sql",
		yml: "yaml",
		yaml: "yaml",
		toml: "ini",
		ini: "ini",
		dockerfile: "dockerfile",
		env: "properties",
	};
	return byExt[ext] ?? null;
}

/** Highlight `code` for `name`; returns HTML string (safe to inject). */
export function highlight(code: string, name: string): string {
	const lang = hljsLanguage(name);
	if (lang && hljs.getLanguage(lang)) {
		try {
			return hljs.highlight(code, { language: lang }).value;
		} catch {
			/* fall through to escape */
		}
	}
	return escapeHtml(code);
}

function escapeHtml(s: string): string {
	return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
