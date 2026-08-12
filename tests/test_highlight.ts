/**
 * Runnable check for the syntax-highlighting / HTML-escaping path
 * (src/renderer/src/components/highlight.ts). Run: npm run test:highlight
 * Fails if highlight() leaks raw HTML (XSS) or never applies a known language.
 */
import assert from "node:assert/strict";
import {
	highlight,
	hljsLanguage,
} from "../src/renderer/src/components/highlight.ts";

function run(): void {
	// Language mapping.
	assert.equal(hljsLanguage("a.ts"), "typescript");
	assert.equal(hljsLanguage("a.tsx"), "typescript");
	assert.equal(hljsLanguage("style.css"), "css");
	assert.equal(hljsLanguage("x.unknown_zzz"), null);

	// A script payload must be escaped, not emitted as raw HTML.
	const evil = `<script>alert("x")</script> & <b>`;
	const out = highlight(evil, "x.ts");
	assert.ok(!out.includes("<script>"), "script tag must be escaped");
	assert.ok(!out.includes("<b>"), "tag must be escaped");
	assert.ok(out.includes("&lt;script&gt;"), "script tag HTML-escaped");
	assert.ok(out.includes("&amp;"), "ampersand escaped");

	// Unknown language still escapes (falls back to plain text).
	const fallback = highlight(`<img src=x onerror=alert(1)>`, "unknown.zzz");
	assert.ok(!fallback.includes("<img"), "unknown-lang path escapes too");
	assert.ok(fallback.includes("&lt;img"), "unknown-lang escaped output");

	// Known language actually highlights (produces span tokens for TS).
	const ts = highlight("const x: number = 1;", "a.ts");
	assert.ok(ts.includes("<span"), "known language emits highlight tokens");

	console.log("✓ highlight: language mapping + XSS-safe escaping correct");
}

run();
