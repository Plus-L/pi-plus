/**
 * Shared motion tokens — the spring/easing vocabulary for the whole app.
 *
 * One easing curve and four spring families. Before this module ~20 call
 * sites hand-rolled their transition objects with 5 stiffness and 5 damping
 * variants that had drifted apart; now every surface springs from the same
 * small set so the app's motion reads as one system.
 *
 * Usage:
 *   transition={reduce ? { duration: 0 } : SPRINGS.pop}
 *   transition={{ duration: 0.2, ease: EASE_OUT }}
 *
 * Timed durations stay inline at their call sites — they're tuned per
 * surface (0.12-0.22 menus/popovers, 0.4-0.5 content enters) and collapsing
 * them into fixed buckets would change real timings. All values animate
 * transform/opacity only (never layout props) and every call site still
 * gates on useReducedMotion() — the tokens are pure data.
 */

/** The one easing curve (ease-out-quint-like) used for every timed tween.
 *  Typed as a mutable tuple so it satisfies Motion's BezierDefinition. */
export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Spring families, tuned by the mass being moved. */
export const SPRINGS = {
	/** Popovers and dialogs popping open from a surface (the majority). */
	pop: { type: "spring", stiffness: 480, damping: 36, mass: 0.8 } as const,
	/** Light micro-elements: chips, pills, small indicators. */
	chip: { type: "spring", stiffness: 480, damping: 34, mass: 0.7 } as const,
	/** Larger/heavier surfaces sliding: toasts, wide menus. */
	glide: { type: "spring", stiffness: 420, damping: 34, mass: 0.9 } as const,
	/** Shared layoutId markers (active-tab bars) — fast, no overshoot. */
	marker: { type: "spring", stiffness: 520, damping: 42 } as const,
} as const;
