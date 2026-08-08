/**
 * Theme registry — the ids/labels for the app's built-in themes. The actual
 * color values live in `styles.css` as per-theme CSS variable blocks keyed by
 * the `data-theme` attribute on <html>. Keep this list in sync with those
 * blocks (and the `:root` default, which is `midnight`).
 */
export type ThemeId = "midnight" | "daylight" | "ember" | "paper" | "darkplus";

export interface ThemeOption {
	id: ThemeId;
	label: string;
	/** Short descriptor shown under the label in the picker. */
	description: string;
}

export const THEMES: ThemeOption[] = [
	{
		id: "midnight",
		label: "Midnight",
		description: "Cool dark · emerald",
	},
	{
		id: "daylight",
		label: "Daylight",
		description: "Cool light · emerald",
	},
	{
		id: "ember",
		label: "Ember",
		description: "Warm dark · clay",
	},
	{
		id: "paper",
		label: "Paper",
		description: "Warm light · clay",
	},
	{
		id: "darkplus",
		label: "Dark+",
		description: "VS Code Dark+ · blue",
	},
];

export const DEFAULT_THEME: ThemeId = "midnight";

const THEME_KEY = "pi-plus:theme";

export function loadTheme(): ThemeId {
	try {
		const saved = localStorage.getItem(THEME_KEY);
		if (saved && THEMES.some((t) => t.id === saved)) return saved as ThemeId;
	} catch {
		/* ignore */
	}
	return DEFAULT_THEME;
}

/** Persist + apply a theme to the document root (`data-theme` on <html>). */
export function applyTheme(theme: ThemeId): void {
	document.documentElement.dataset.theme = theme;
	try {
		localStorage.setItem(THEME_KEY, theme);
	} catch {
		/* ignore */
	}
}
