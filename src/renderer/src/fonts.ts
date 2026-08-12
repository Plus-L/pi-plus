/**
 * Typography preferences — t3code-style, flat and family-name-based.
 *
 * Four values, persisted independently in localStorage:
 *   fontFamilyInterface / fontFamilyCode  — a font family NAME ("" = default)
 *   fontSizeInterface / fontSizeCode       — integer CSS pixels
 *
 * `applyTypography` writes them as CSS variables on <html>:
 *   --font-sans / --font-mono  — chosen name prepended to a default stack, so
 *                                body and every font-mono utility follow along.
 *   --font-scale               — interface px ÷ body baseline (12px). Reuses the
 *                                `.text-[Npx]` overrides in styles.css so the
 *                                whole UI scales with hierarchy preserved.
 *   --font-size-code           — absolute px, consumed by code surfaces (the
 *                                Markdown <pre> and the terminal) so code size
 *                                is independent of the interface size.
 *
 * The family pickers enumerate installed fonts via `window.queryLocalFonts`
 * (see FontFamilyPicker.tsx); empty custom falls back to the stacks below.
 */

/** Fallback stacks used when no custom family is chosen (or after it). */
export const DEFAULT_SANS_STACK =
	'"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
export const DEFAULT_MONO_STACK =
	'"Geist Mono", ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';

/** Family name shown for the "Default" picker option. */
export const DEFAULT_INTERFACE_FAMILY = "Geist";
export const DEFAULT_CODE_FAMILY = "Geist Mono";

// Interface size drives --font-scale against this body baseline, so typing 14
// makes the dominant text-[12px] body render at 14px.
const INTERFACE_BASE_PX = 12;

export const MIN_INTERFACE_SIZE = 12;
export const MAX_INTERFACE_SIZE = 22;
export const DEFAULT_INTERFACE_SIZE = 14;

export const MIN_CODE_SIZE = 11;
export const MAX_CODE_SIZE = 20;
export const DEFAULT_CODE_SIZE = 13;

const FAMILY_INTERFACE_KEY = "pi-plus:font-interface";
const FAMILY_CODE_KEY = "pi-plus:font-code";
const SIZE_INTERFACE_KEY = "pi-plus:font-size-interface";
const SIZE_CODE_KEY = "pi-plus:font-size-code";

function clampInt(
	value: unknown,
	min: number,
	max: number,
	fallback: number,
): number {
	const n = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, Math.round(n)));
}

/** Wrap a family name in quotes if it needs them (contains whitespace). */
function quoteFamily(name: string): string {
	const trimmed = name.trim();
	if (/^".*"$|^'.*'$/.test(trimmed)) return trimmed;
	return trimmed.includes(" ") || /\s/.test(trimmed) ? `"${trimmed}"` : trimmed;
}

/** Compose `<quoted custom>, <fallback stack>`; empty custom → fallback only. */
export function fontStack(custom: string, fallback: string): string {
	const c = custom.trim();
	return c ? `${quoteFamily(c)}, ${fallback}` : fallback;
}

export function loadFontFamilyInterface(): string {
	try {
		return localStorage.getItem(FAMILY_INTERFACE_KEY) ?? "";
	} catch {
		return "";
	}
}
export function loadFontFamilyCode(): string {
	try {
		return localStorage.getItem(FAMILY_CODE_KEY) ?? "";
	} catch {
		return "";
	}
}
export function loadFontSizeInterface(): number {
	try {
		return clampInt(
			localStorage.getItem(SIZE_INTERFACE_KEY),
			MIN_INTERFACE_SIZE,
			MAX_INTERFACE_SIZE,
			DEFAULT_INTERFACE_SIZE,
		);
	} catch {
		return DEFAULT_INTERFACE_SIZE;
	}
}
export function loadFontSizeCode(): number {
	try {
		return clampInt(
			localStorage.getItem(SIZE_CODE_KEY),
			MIN_CODE_SIZE,
			MAX_CODE_SIZE,
			DEFAULT_CODE_SIZE,
		);
	} catch {
		return DEFAULT_CODE_SIZE;
	}
}

/**
 * Apply + persist the four typography values to the document root. Inline
 * styles on <html> win over the :root @theme declarations, so the whole tree
 * updates live without a per-component prop change.
 */
export function applyTypography(
	familyInterface: string,
	familyCode: string,
	sizeInterface: number,
	sizeCode: number,
): void {
	const sI = clampInt(
		sizeInterface,
		MIN_INTERFACE_SIZE,
		MAX_INTERFACE_SIZE,
		DEFAULT_INTERFACE_SIZE,
	);
	const sC = clampInt(
		sizeCode,
		MIN_CODE_SIZE,
		MAX_CODE_SIZE,
		DEFAULT_CODE_SIZE,
	);
	const root = document.documentElement;
	root.style.setProperty("--font-sans", fontStack(familyInterface, DEFAULT_SANS_STACK));
	root.style.setProperty("--font-mono", fontStack(familyCode, DEFAULT_MONO_STACK));
	root.style.setProperty("--font-scale", String(sI / INTERFACE_BASE_PX));
	root.style.setProperty("--font-size-code", `${sC}px`);
	try {
		localStorage.setItem(FAMILY_INTERFACE_KEY, familyInterface);
		localStorage.setItem(FAMILY_CODE_KEY, familyCode);
		localStorage.setItem(SIZE_INTERFACE_KEY, String(sI));
		localStorage.setItem(SIZE_CODE_KEY, String(sC));
	} catch {
		/* ignore */
	}
}
