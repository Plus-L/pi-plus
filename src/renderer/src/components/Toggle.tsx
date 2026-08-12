import { useState } from "react";

interface Props {
	/** Controlled checked state. When omitted, the toggle is uncontrolled
	 *  (seeded from `defaultChecked`) — mirrors the native checkbox API so
	 *  placeholder rows that aren't wired to App state still work visually. */
	checked?: boolean;
	defaultChecked?: boolean;
	onChange?: (next: boolean) => void;
	disabled?: boolean;
	"aria-label"?: string;
}

/**
 * Custom switch for boolean settings, replacing the native checkbox so every
 * toggle reads as one motivated accent moment (emerald = on). Controlled via
 * `checked`+`onChange`, or uncontrolled via `defaultChecked` (native parity).
 *
 * Motion is transform only (the knob slides) plus a colour crossfade on the
 * track — both frozen by the global `prefers-reduced-motion` media query.
 */
export function Toggle({
	checked,
	defaultChecked,
	onChange,
	disabled,
	"aria-label": ariaLabel,
}: Props): React.JSX.Element {
	const controlled = checked !== undefined;
	const [internal, setInternal] = useState(defaultChecked ?? false);
	const value = controlled ? (checked as boolean) : internal;

	function handleClick(): void {
		if (disabled) return;
		const next = !value;
		if (!controlled) setInternal(next);
		onChange?.(next);
	}

	return (
		<button
			type="button"
			role="switch"
			aria-checked={value}
			aria-label={ariaLabel}
			disabled={disabled}
			onClick={handleClick}
			className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 active:scale-95 ${
				value ? "bg-accent-500" : "bg-ink-700"
			} ${disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"}`}
		>
			{/* Track 36px (w-9), knob 14px (w-3.5): 3px margin each side, so the
			    on-state rests at translate-x 19px for exact symmetry with the
			    off-state's 3px. */}
			<span
				className={`inline-block h-3.5 w-3.5 rounded-full bg-ink-100 transition-transform duration-200 ${
					value ? "translate-x-[19px]" : "translate-x-[3px]"
				}`}
			/>
		</button>
	);
}
