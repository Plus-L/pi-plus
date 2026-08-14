import { useEffect, useRef } from "react";
import { Terminal, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

function rootColor(name: string): string {
	return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function terminalTheme(): ITheme {
	const ink950 = rootColor("--ink-950");
	const ink900 = rootColor("--ink-900");
	const ink800 = rootColor("--ink-800");
	const ink700 = rootColor("--ink-700");
	const ink500 = rootColor("--ink-500");
	const ink300 = rootColor("--ink-300");
	const ink200 = rootColor("--ink-200");
	const ink100 = rootColor("--ink-100");
	const accent300 = rootColor("--accent-300");
	const accent400 = rootColor("--accent-400");
	const err300 = rootColor("--err-300");
	const err400 = rootColor("--err-400");
	const warn400 = rootColor("--warn-400");
	const info400 = rootColor("--info-400");

	return {
		background: ink950,
		foreground: ink200,
		cursor: accent400,
		cursorAccent: ink950,
		selectionBackground: ink800,
		black: ink950,
		red: err400,
		green: accent400,
		yellow: warn400,
		blue: info400,
		magenta: accent300,
		cyan: info400,
		white: ink300,
		brightBlack: ink500,
		brightRed: err300,
		brightGreen: accent300,
		brightYellow: warn400,
		brightBlue: info400,
		brightMagenta: accent300,
		brightCyan: info400,
		brightWhite: ink100,
	};
}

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
			theme: terminalTheme(),
			cursorBlink: true,
			scrollback: 5000,
		});
		const fit = new FitAddon();
		term.loadAddon(fit);
		term.open(hostRef.current);
		termRef.current = term;

		const onData = term.onData((d) => window.pi.ptyInput(d));
		const offData = window.pi.ptyData((d) => term.write(d));
		const fitNow = () => {
			try {
				fit.fit();
				window.pi.ptyResize(term.cols, term.rows);
			} catch {
				/* host not laid out yet */
			}
		};
		fitNow();
		const ro = new ResizeObserver(fitNow);
		ro.observe(hostRef.current);
		const themeObserver = new MutationObserver(() => {
			term.options.theme = terminalTheme();
			// Font family/size also live in CSS vars — re-read them so a
			// settings change applies to the running terminal, not just the
			// next mount.
			const rootStyle = getComputedStyle(document.documentElement);
			term.options.fontFamily =
				rootStyle.getPropertyValue("--font-mono").trim() ||
				'"Geist Mono", ui-monospace, monospace';
			term.options.fontSize =
				parseInt(rootStyle.getPropertyValue("--font-size-code"), 10) || 13;
		});
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-theme", "style"],
		});

		return () => {
			onData.dispose();
			offData();
			ro.disconnect();
			themeObserver.disconnect();
			term.dispose();
			termRef.current = null;
		};
	}, []);

	return <div ref={hostRef} className="h-full w-full overflow-hidden p-1" />;
}
