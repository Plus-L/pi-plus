import {
	IconFile,
	IconFileCode2,
	IconFileMusic,
	IconFileTypeBmp,
	IconFileTypeCss,
	IconFileTypeCsv,
	IconFileTypeDoc,
	IconFileTypeHtml,
	IconFileTypeJs,
	IconFileTypeJsx,
	IconFileTypePdf,
	IconFileTypePhp,
	IconFileTypePng,
	IconFileTypePpt,
	IconFileTypeRs,
	IconFileTypeSql,
	IconFileTypeSvg,
	IconFileTypeTs,
	IconFileTypeTsx,
	IconFileTypeTxt,
	IconFileTypeVue,
	IconFileTypeXls,
	IconFileTypeXml,
	IconFileTypeZip,
	IconFileVector,
	IconMarkdown,
	IconJson,
	IconBinary,
	IconTerminal,
} from "@tabler/icons-react";
import type { TablerIcon } from "@tabler/icons-react";

/**
 * Per-language file icons for the Files tree. Extension -> tabler icon,
 * all rendered in ink tones (design system: one accent, cool neutrals —
 * the icon SHAPE conveys the type; git-status badges carry the color).
 */

const EXT_ICON: Record<string, TablerIcon> = {
	// Code — language-branded shapes
	ts: IconFileTypeTs,
	tsx: IconFileTypeTsx,
	js: IconFileTypeJs,
	jsx: IconFileTypeJsx,
	rs: IconFileTypeRs,
	php: IconFileTypePhp,
	jsm: IconFileTypeJs,
	mjs: IconFileTypeJs,
	cjs: IconFileTypeJs,
	css: IconFileTypeCss,
	scss: IconFileTypeCss,
	html: IconFileTypeHtml,
	htm: IconFileTypeHtml,
	vue: IconFileTypeVue,
	sql: IconFileTypeSql,
	// Data / config
	json: IconJson,
	xml: IconFileTypeXml,
	svg: IconFileTypeSvg,
	csv: IconFileTypeCsv,
	env: IconBinary,
	sh: IconTerminal,
	bash: IconTerminal,
	zsh: IconTerminal,
	md: IconMarkdown,
	markdown: IconMarkdown,
	// Docs
	txt: IconFileTypeTxt,
	doc: IconFileTypeDoc,
	docx: IconFileTypeDoc,
	pdf: IconFileTypePdf,
	ppt: IconFileTypePpt,
	pptx: IconFileTypePpt,
	xls: IconFileTypeXls,
	xlsx: IconFileTypeXls,
	// Media / images
	png: IconFileTypePng,
	jpg: IconFileTypePng,
	jpeg: IconFileTypePng,
	gif: IconFileTypeBmp,
	webp: IconFileTypeBmp,
	ico: IconFileTypeBmp,
	mp3: IconFileMusic,
	wav: IconFileMusic,
	ogg: IconFileMusic,
	mp4: IconFileMusic,
	// Archives
	zip: IconFileTypeZip,
	tar: IconFileTypeZip,
	gz: IconFileTypeZip,
	// Generic / code-ish fallbacks
	tsconfig: IconFileCode2,
	c: IconFileCode2,
	h: IconFileCode2,
	py: IconFileCode2,
	rb: IconFileCode2,
	go: IconFileCode2,
	java: IconFileCode2,
	kt: IconFileCode2,
	swift: IconFileCode2,
	yml: IconFileCode2,
	yaml: IconFileCode2,
	toml: IconFileCode2,
	lock: IconFileCode2,
	eslintrc: IconFileCode2,
	prettierrc: IconFileCode2,
	gitignore: IconFileCode2,
	svgx: IconFileVector,
};

/** The dominant extension of a filename (handles dotted basenames). */
function extOf(name: string): string {
	const base = name.toLowerCase();
	const dot = base.lastIndexOf(".");
	if (dot <= 0) return base; // dotfile like `.env` / `.gitignore`
	return base.slice(dot + 1);
}

export function fileIcon(name: string): TablerIcon {
	return EXT_ICON[extOf(name)] ?? IconFile;
}

/** Per-icon muted color (ink tones only; stays on-brand across themes). */
export function fileIconClass(name: string): string {
	const e = extOf(name);
	// Slightly brighter for code-ish / brandable types; muted default.
	if (
		e === "ts" ||
		e === "tsx" ||
		e === "js" ||
		e === "jsx" ||
		e === "css" ||
		e === "html" ||
		e === "json" ||
		e === "md"
	)
		return "text-ink-400";
	return "text-ink-500";
}
