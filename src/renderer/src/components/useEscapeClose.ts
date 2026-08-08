import { useEffect } from "react";

/**
 * Close an overlay on Escape. `active` gates the listener so a dialog mounted
 * via an `open` prop (never unmounting) still closes correctly.
 */
export function useEscapeClose(active: boolean, onClose: () => void): void {
	useEffect(() => {
		if (!active) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [active, onClose]);
}
