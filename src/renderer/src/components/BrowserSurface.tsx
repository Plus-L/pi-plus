import { useEffect, useRef, useState } from "react";
import {
	IconGlobe,
	IconRefresh,
	IconArrowLeft,
	IconArrowRight,
} from "@tabler/icons-react";

/**
 * Browser surface: an embedded <webview> pointing at the app-under-development.
 * The user can navigate / interact with it directly. Defaults to the Vite dev
 * server URL (localhost:5173), editable in the address bar.
 *
 * <webview> runs in an isolated process (webviewTag enabled in main), so the
 * app preview can't reach this window's preload.
 */

const DEFAULT_URL = "http://localhost:5173";

/** Electron-specific webview methods not present on HTMLWebViewElement. */
interface WebviewLike {
	getURL(): string;
	goBack(): void;
	goForward(): void;
	addEventListener(type: string, cb: () => void): void;
	removeEventListener(type: string, cb: () => void): void;
}

export function BrowserSurface(): React.JSX.Element {
	const [url, setUrl] = useState(DEFAULT_URL);
	const [addr, setAddr] = useState(DEFAULT_URL);
	const [loading, setLoading] = useState(false);
	const wvRef = useRef<HTMLWebViewElement | null>(null);
	const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

	useEffect(() => {
		setLoadedUrl(DEFAULT_URL);
	}, []);

	useEffect(() => {
		const wv = wvRef.current as WebviewLike | null;
		if (!wv) return;
		const onStart = () => setLoading(true);
		const onStop = () => setLoading(false);
		const onNav = () => setAddr(wv.getURL());
		wv.addEventListener("did-start-loading", onStart);
		wv.addEventListener("did-stop-loading", onStop);
		wv.addEventListener("did-navigate", onNav);
		wv.addEventListener("did-navigate-in-page", onNav);
		return () => {
			wv.removeEventListener("did-start-loading", onStart);
			wv.removeEventListener("did-stop-loading", onStop);
			wv.removeEventListener("did-navigate", onNav);
			wv.removeEventListener("did-navigate-in-page", onNav);
		};
	}, []);

	function navigate(): void {
		const target = addr.trim() || DEFAULT_URL;
		setUrl(target);
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			{/* Address bar */}
			<div className="flex items-center gap-1.5 border-b border-ink-700/50 px-2 py-1.5">
				<button
					onClick={() => (wvRef.current as WebviewLike | null)?.goBack()}
					className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Back"
				>
					<IconArrowLeft size={13} />
				</button>
				<button
					onClick={() => (wvRef.current as WebviewLike | null)?.goForward()}
					className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Forward"
				>
					<IconArrowRight size={13} />
				</button>
				<button
					onClick={() => {
						if (loadedUrl) setUrl(loadedUrl);
					}}
					className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Reload"
				>
					<IconRefresh size={13} className={loading ? "animate-spin" : ""} />
				</button>
				<form
					className="flex min-w-0 flex-1 items-center gap-1.5 rounded bg-ink-900 px-2 py-1"
					onSubmit={(e) => {
						e.preventDefault();
						navigate();
					}}
				>
					<IconGlobe size={12} className="shrink-0 text-ink-600" />
					<input
						value={addr}
						onChange={(e) => setAddr(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") navigate();
						}}
						spellCheck={false}
						className="w-full bg-transparent font-mono text-[11px] text-ink-200 outline-none"
						placeholder="http://localhost:5173"
					/>
				</form>
			</div>

			{/* Embedded webview */}
			<div className="min-h-0 flex-1 bg-ink-900">
				{url ? (
					<webview
						ref={wvRef}
						src={url}
						partition="persist:pi-plus-preview"
						allowpopups
						style={{ width: "100%", height: "100%" }}
					/>
				) : null}
			</div>
		</div>
	);
}
