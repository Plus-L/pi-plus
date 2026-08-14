import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";

export interface SelectOption {
	value: string;
	label: string;
	/** Optional group heading; options that share a `group` render under one
	 * header, in first-appearance order (replaces native <optgroup>). */
	group?: string;
	/** Tooltip for the option row. */
	title?: string;
}

interface Props {
	value: string;
	onChange: (value: string) => void;
	options: SelectOption[];
	ariaLabel?: string;
	/** Extra classes for the trigger (e.g. `font-mono`, a max-width). */
	className?: string;
	disabled?: boolean;
}

/**
 * Fully custom single-select combobox. Replaces native <select> so the opened
 * list is part of the design system (themed rows, group headers, accent check,
 * soft motion) instead of an un-styleable OS popup.
 *
 * Behaviour mirrors the WAI-ARIA select-only combobox: the trigger keeps DOM
 * focus and owns all keyboard input; the listbox is a non-focusable popover
 * pointed at by `aria-activedescendant`. Absolute-positioned below (or above,
 * when space is tight) the trigger; closes on outside-click / Escape / scroll.
 * Motion is opacity + transform only, frozen under prefers-reduced-motion.
 */
export function Select({
	value,
	onChange,
	options,
	ariaLabel,
	className,
	disabled,
}: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const listId = useId();

	const selectedIndex = useMemo(
		() => options.findIndex((o) => o.value === value),
		[options, value],
	);
	const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

	// Group options by `group`, preserving first-appearance order.
	const groups = useMemo(() => {
		const order: string[] = [];
		const map = new Map<string, SelectOption[]>();
		for (const opt of options) {
			const g = opt.group ?? "";
			if (!map.has(g)) {
				map.set(g, []);
				order.push(g);
			}
			map.get(g)!.push(opt);
		}
		return order.map((g) => ({ label: g, items: map.get(g)! }));
	}, [options]);

	// Open → snap the active row to the selected option (or the first).
	useEffect(() => {
		if (open) setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
	}, [open, selectedIndex]);

	// Keep the active row scrolled into view while navigating by keyboard.
	useEffect(() => {
		if (!open) return;
		const el = listRef.current?.querySelector<HTMLElement>(
			`[data-i="${activeIndex}"]`,
		);
		el?.scrollIntoView({ block: "nearest" });
	}, [activeIndex, open]);

	// Close on outside pointer or Escape. The popover is absolute-positioned,
	// so it scrolls with the trigger — no detach, hence no scroll-close (that
	// would also kill scrolling the long option list itself).
	useEffect(() => {
		if (!open) return;
		const onDown = (e: MouseEvent): void => {
			const t = e.target as Node;
			if (
				!triggerRef.current?.contains(t) &&
				!listRef.current?.contains(t)
			)
				setOpen(false);
		};
		const onKey = (e: KeyboardEvent): void => {
			if (e.key === "Escape") setOpen(false);
		};
		window.addEventListener("mousedown", onDown);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("mousedown", onDown);
			window.removeEventListener("keydown", onKey);
		};
	}, [open]);

	function selectIndex(i: number): void {
		const opt = options[i];
		if (!opt) return;
		onChange(opt.value);
		setOpen(false);
	}

	function onKeyDown(e: React.KeyboardEvent): void {
		if (disabled) return;
		switch (e.key) {
			case "ArrowDown":
				e.preventDefault();
				if (!open) setOpen(true);
				else
					setActiveIndex((i) => (i + 1) % Math.max(1, options.length));
				break;
			case "ArrowUp":
				e.preventDefault();
				if (!open) setOpen(true);
				else
					setActiveIndex(
						(i) => (i - 1 + options.length) % Math.max(1, options.length),
					);
				break;
			case "Home":
				if (open) {
					e.preventDefault();
					setActiveIndex(0);
				}
				break;
			case "End":
				if (open) {
					e.preventDefault();
					setActiveIndex(Math.max(0, options.length - 1));
				}
				break;
			case "Enter":
			case " ":
				e.preventDefault();
				if (open) selectIndex(activeIndex);
				else setOpen(true);
				break;
			case "Escape":
				if (open) {
					e.preventDefault();
					setOpen(false);
				}
				break;
			case "Tab":
				setOpen(false);
				break;
		}
	}

	// Flip the popover up when there's more room above than below.
	const flipUp = useMemo(() => {
		if (!open) return false;
		const r = triggerRef.current?.getBoundingClientRect();
		if (!r) return false;
		const below = window.innerHeight - r.bottom;
		return below < 240 && r.top > below;
	}, [open]);

	const optionId = (i: number): string => `${listId}-opt-${i}`;

	return (
		<div className="relative inline-flex">
			<button
				ref={triggerRef}
				type="button"
				disabled={disabled}
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={open ? listId : undefined}
				aria-label={ariaLabel}
				aria-activedescendant={open ? optionId(activeIndex) : undefined}
				onClick={() => !disabled && setOpen((o) => !o)}
				onKeyDown={onKeyDown}
				className={`flex items-center gap-1.5 rounded-md border bg-ink-900 py-1 pl-3 pr-8 text-[12px] text-ink-200 outline-none transition-all duration-150 hover:border-ink-600 focus:border-accent-400 focus:ring-2 focus:ring-accent-500/25 active:scale-[0.98] ${
					open ? "border-accent-400" : "border-ink-700"
				} ${disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"} ${className ?? ""}`}
			>
				<span className="truncate">{selected?.label ?? ""}</span>
			</button>
			<IconChevronDown
				size={12}
				className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-500 transition-transform duration-200 ${
					open ? "rotate-180" : ""
				}`}
				aria-hidden
			/>

			<AnimatePresence>
				{open && (
					<motion.div
						ref={listRef}
						role="listbox"
						id={listId}
						aria-label={ariaLabel}
						initial={reduce ? false : { opacity: 0, y: flipUp ? 4 : -4 }}
						animate={{ opacity: 1, y: 0 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0, y: flipUp ? 4 : -4 }}
						transition={
							reduce
								? { duration: 0 }
								: { duration: 0.14, ease: EASE_OUT }
						}
						className={`absolute z-50 max-h-72 min-w-full max-w-[80vw] overflow-y-auto rounded-md border border-ink-700 bg-ink-900 p-1 shadow-[0_8px_32px_rgba(0,0,0,0.3)] ${
							flipUp ? "bottom-full mb-1" : "top-full mt-1"
						}`}
					>
						{groups.map((g) => (
							<div
								key={g.label || "__"}
								className={g.label ? "mb-1 last:mb-0" : ""}
								role={g.label ? "group" : undefined}
								aria-label={g.label || undefined}
							>
								{g.label && (
									<div className="px-2.5 pb-1 pt-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-ink-500">
										{g.label}
									</div>
								)}
								{g.items.map((opt) => {
									const i = options.indexOf(opt);
									const isActive = i === activeIndex;
									const isSelected = opt.value === value;
									return (
										<div
											key={opt.value}
											id={optionId(i)}
											role="option"
											data-i={i}
											aria-selected={isSelected}
											title={opt.title}
											onMouseEnter={() => setActiveIndex(i)}
											onClick={() => selectIndex(i)}
											className={`flex cursor-pointer items-center justify-between gap-3 rounded px-2.5 py-1.5 text-left text-[12px] transition-colors ${
												isActive ? "bg-ink-700/70" : ""
											} ${isSelected ? "text-accent-300" : "text-ink-200"}`}
										>
											<span className="truncate">{opt.label}</span>
											{isSelected && (
												<IconCheck
													size={12}
													className="shrink-0 text-accent-400"
												/>
											)}
										</div>
									);
								})}
							</div>
						))}
						{options.length === 0 && (
							<div className="px-2.5 py-2 text-[11px] text-ink-500">
								No options
							</div>
						)}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
