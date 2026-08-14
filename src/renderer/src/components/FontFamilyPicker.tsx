import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import { IconChevronDown, IconCheck } from "@tabler/icons-react";

/**
 * System-font picker (t3code-style). Enumerates the fonts installed on the OS
 * via the Local Font Access API (`window.queryLocalFonts`), shown in a
 * searchable dropdown with each entry rendered in its own font. A synthetic
 * "Default" entry (empty value) sits on top. When `mono` is set the list is
 * filtered through a canvas-metrics probe so only monospace families show.
 *
 * The enumeration is cached module-level (it is slow and triggers a permission
 * prompt the first time). If the API is unavailable or the user denies the
 * prompt, the control falls back to a plain text input — so this never breaks
 * in a bare-browser preview or a locked-down environment.
 */

type LocalFontData = {
	family: string;
	fullName: string;
	postscriptName: string;
	style: string;
};
type QueryLocalFonts = () => Promise<LocalFontData[]>;

function getQueryLocalFonts(): QueryLocalFonts | undefined {
	if (typeof window === "undefined") return undefined;
	const w = window as unknown as { queryLocalFonts?: QueryLocalFonts };
	return typeof w.queryLocalFonts === "function" ? w.queryLocalFonts : undefined;
}

// One shared canvas for the monospace probe (created lazily, off the hot path).
let probeCtx: CanvasRenderingContext2D | null = null;
function getProbe(): CanvasRenderingContext2D | null {
	if (probeCtx) return probeCtx;
	if (typeof document === "undefined") return null;
	probeCtx = document.createElement("canvas").getContext("2d");
	return probeCtx;
}
const monoCache = new Map<string, boolean>();

/** A family is monospace if a narrow glyph and a wide glyph share an advance. */
function isMonospaceFamily(family: string): boolean {
	const cached = monoCache.get(family);
	if (cached !== undefined) return cached;
	const ctx = getProbe();
	if (!ctx) {
		monoCache.set(family, false);
		return false;
	}
	// Fall back to a proportional face: an unavailable family then reads as
	// non-monospace (the safe default) rather than falsely as mono.
	const setFont = () => {
		ctx.font = `72px "${family.replace(/"/g, '\\"')}", sans-serif`;
	};
	setFont();
	const wM = ctx.measureText("MMMMMMMMMM").width;
	setFont();
	const wI = ctx.measureText("iiiiiiiiii").width;
	const isMono = wM > 0 && wI / wM > 0.9;
	monoCache.set(family, isMono);
	return isMono;
}

type Catalog = { families: string[]; mono: Set<string> };
let catalogPromise: Promise<Catalog | null> | null = null;

/** Enumerate + probe once, then hand every picker the same cached catalog. */
function loadFontCatalog(): Promise<Catalog | null> {
	if (catalogPromise) return catalogPromise;
	const q = getQueryLocalFonts();
	if (!q) {
		catalogPromise = Promise.resolve(null);
		return catalogPromise;
	}
	catalogPromise = (async () => {
		try {
			const data = await q();
			const seen = new Set<string>();
			const families: string[] = [];
			for (const f of data) {
				const name = (f.family ?? "").trim();
				if (!name || seen.has(name)) continue;
				seen.add(name);
				families.push(name);
			}
			families.sort((a, b) => a.localeCompare(b));
			const mono = new Set<string>();
			for (const name of families) if (isMonospaceFamily(name)) mono.add(name);
			return { families, mono };
		} catch {
			return null; // permission denied / failure → caller uses text fallback
		}
	})();
	return catalogPromise;
}

/** Build a CSS font-family value for an inline style: `"Name", sans-serif`. */
function cssFamily(name: string): string {
	const trimmed = name.trim();
	const quoted = /\s/.test(trimmed) && !/^".*"$|^'.*'$/.test(trimmed) ? `"${trimmed}"` : trimmed;
	return `${quoted}, sans-serif`;
}

const RENDER_CAP = 200;

interface Props {
	/** Current family name, or "" for the default. */
	value: string;
	onChange: (family: string) => void;
	/** Filter the list to monospace families (for the Code picker). */
	mono?: boolean;
	/** Label shown for the "" (default) entry. */
	defaultLabel: string;
	/** Accessible label for the trigger. */
	ariaLabel?: string;
}

/** Text input for the no-enumeration fallback. Local draft, committed on
 *  blur/Enter — typing must not re-render the app shell per keystroke. */
function DeniedInput({
	value,
	onChange,
	placeholder,
	ariaLabel,
}: {
	value: string;
	onChange: (family: string) => void;
	placeholder: string;
	ariaLabel: string;
}): React.JSX.Element {
	const [draft, setDraft] = useState(value);
	const [focused, setFocused] = useState(false);

	useEffect(() => {
		if (!focused) setDraft(value);
	}, [value, focused]);

	function commit(): void {
		const next = draft.trim();
		onChange(next);
		setDraft(next);
	}

	return (
		<input
			type="text"
			value={draft}
			onChange={(e) => setDraft(e.target.value)}
			onFocus={() => setFocused(true)}
			onBlur={() => {
				setFocused(false);
				commit();
			}}
			onKeyDown={(e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					(e.target as HTMLInputElement).blur();
				} else if (e.key === "Escape") {
					e.preventDefault();
					setDraft(value);
					(e.target as HTMLInputElement).blur();
				}
			}}
			placeholder={placeholder}
			aria-label={ariaLabel}
			className="w-40 rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none focus:border-ink-600"
		/>
	);
}

export function FontFamilyPicker({
	value,
	onChange,
	mono,
	defaultLabel,
	ariaLabel,
}: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [catalog, setCatalog] = useState<Catalog | null>(null);
	const [denied, setDenied] = useState(false);

	// Kick off the cached enumeration on mount.
	useEffect(() => {
		let cancelled = false;
		loadFontCatalog().then((c) => {
			if (cancelled) return;
			if (c) setCatalog(c);
			else setDenied(true);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	// Escape closes (only while open).
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setOpen(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open]);

	const list = useMemo(() => {
		if (!catalog) return [] as string[];
		const source = mono
			? catalog.families.filter((f) => catalog.mono.has(f))
			: catalog.families;
		const q = query.trim().toLowerCase();
		const filtered = q ? source.filter((f) => f.toLowerCase().includes(q)) : source;
		return filtered.slice(0, RENDER_CAP);
	}, [catalog, mono, query]);

	const display = value || defaultLabel;

	// Fallback: no enumeration available — let the user type a family name.
	// The draft is local (committed on blur/Enter) so typing never re-renders
	// App or rewrites the CSS variables per keystroke.
	if (denied) {
		return (
			<DeniedInput
				value={value}
				onChange={onChange}
				placeholder={defaultLabel ?? ""}
				ariaLabel={ariaLabel ?? ""}
			/>
		);
	}

	return (
		<div className="relative">
			<button
				type="button"
				onClick={() => setOpen((o) => !o)}
				aria-label={ariaLabel}
				className="flex max-w-[12rem] items-center gap-1 rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[12px] text-ink-200 outline-none hover:border-ink-600"
			>
				<span
					className="truncate"
					style={value ? { fontFamily: cssFamily(value) } : undefined}
				>
					{display}
				</span>
				<IconChevronDown size={12} className="shrink-0 text-ink-500" />
			</button>

			<AnimatePresence>
				{open && (
					<>
						{/* Click-away layer (sits below the panel, above peer controls). */}
						<div
							className="fixed inset-0 z-40"
							onClick={() => setOpen(false)}
							aria-hidden
						/>
						<motion.div
							initial={reduce ? false : { opacity: 0, y: -4 }}
							animate={{ opacity: 1, y: 0 }}
							exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
							transition={
								reduce ? { duration: 0 } : { duration: 0.14, ease: EASE_OUT }
							}
							className="absolute right-0 z-50 mt-1 w-64 rounded-md border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
						>
							<div className="border-b border-ink-700/60 p-1.5">
								<input
									autoFocus
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search fonts"
									className="w-full rounded border border-ink-700/60 bg-ink-850 px-2 py-1 text-[12px] text-ink-200 outline-none focus:border-ink-600"
								/>
							</div>
							<div className="max-h-72 overflow-y-auto p-1">
								<button
									type="button"
									onClick={() => {
										onChange("");
										setOpen(false);
										setQuery("");
									}}
									className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[12px] text-ink-300 hover:bg-ink-700/50"
								>
									<span>{defaultLabel}</span>
									{!value && <IconCheck size={12} className="text-accent-400" />}
								</button>
								{catalog &&
									list.map((f) => (
										<button
											type="button"
											key={f}
											onClick={() => {
												onChange(f);
												setOpen(false);
												setQuery("");
											}}
											style={{ fontFamily: cssFamily(f) }}
											className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[12px] text-ink-200 hover:bg-ink-700/50"
										>
											<span className="truncate">{f}</span>
											{value === f && <IconCheck size={12} className="text-accent-400" />}
										</button>
									))}
								{catalog && list.length === 0 && (
									<div className="px-2 py-1.5 text-[11px] text-ink-500">
										No matching fonts
									</div>
								)}
								{!catalog && (
									<div className="px-2 py-1.5 text-[11px] text-ink-500">
										Loading fonts…
									</div>
								)}
							</div>
						</motion.div>
					</>
				)}
			</AnimatePresence>
		</div>
	);
}
