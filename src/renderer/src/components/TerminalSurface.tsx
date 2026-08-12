import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

/**
 * Interactive terminal surface. Backed by a shared node-pty session in main
 * (spawned on agent start). Output streams in via ptyData; input flows out via
 * ptyInput. xterm handles ANSI/color/cursor/scrollback so we don't hand-roll a
 * broken parser.
 */

export function TerminalSurface(): React.JSX.Element {
	const hostRef = useRef<HTMLDivElement>(null);
	const termRef = useRef<Terminal | null>(null);

	useEffect(() => {
		if (!hostRef.current || !window.pi) return;

		// Follow the chosen mono family + code text-size (fonts.ts).
		const rootStyle = getComputedStyle(document.documentElement);
		const mono =
			rootStyle.getPropertyValue("--font-mono").trim() ||
			'"Geist Mono", ui-monospace, monospace';
		const codeSize =
			parseInt(rootStyle.getPropertyValue("--font-size-code"), 10) || 13;

		const term = new Terminal({
			fontFamily: mono,
			fontSize: codeSize,
			lineHeight: 1.3,
			theme: {
				background: "#08090b", // ink-950
				foreground: "#d7d9de", // ink-200
				cursor: "#34d399", // accent-400
				cursorAccent: "#08090b",
				selectionBackground: "#22323f",
				black: "#08090b",
				red: "#f87171",
				green: "#34d399",
				yellow: "#fbbf24",
				blue: "#60a5fa",
				magenta: "#c084fc",
				cyan: "#22d3ee",
				white: "#d7d9de",
				brightBlack: "#52525b",
				brightRed: "#fca5a5",
				brightGreen: "#6ee7b7",
				brightYellow: "#fde047",
				brightBlue: "#93c5fd",
				brightMagenta: "#d8b4fe",
				brightCyan: "#67e8f9",
				brightWhite: "#f4f4f5",
			},
			cursorBlink: true,
			scrollback: 5000,
		});
		const fit = new FitAddon();
		term.loadAddon(fit);
		term.open(hostRef.current);
		termRef.current = term;

		const onData = term.onData((d) => window.pi.ptyInput(d));

		// Stream in from the shared PTY.
		const offData = window.pi.ptyData((d) => term.write(d));

		// Fit on mount + resize.
		const fitNow = () => {
			try {
				fit.fit();
				window.pi.ptyResize(term.cols, term.rows);
			} catch {
				/* host not laid out yet */
			}
		};
		fitNow();
		const ro = new ResizeObserver(() => fitNow());
		ro.observe(hostRef.current);

		return () => {
			onData.dispose();
			offData();
			ro.disconnect();
			term.dispose();
			termRef.current = null;
		};
	}, []);

	return <div ref={hostRef} className="h-full w-full overflow-hidden p-1" />;
}
