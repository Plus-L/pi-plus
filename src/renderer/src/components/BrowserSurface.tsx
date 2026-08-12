import { useEffect, useRef, useState } from "react";
import {
	IconGlobe,
	IconRefresh,
	IconArrowLeft,
	IconArrowRight,
	IconCrosshair,
	IconCamera,
	IconBug,
	IconCopy,
	IconCheck,
	IconX,
	IconDownload,
} from "@tabler/icons-react";
import { useEscapeClose } from "./useEscapeClose";

/**
 * Browser surface: an embedded <webview> pointing at the app-under-development.
 * The user can navigate / interact with it directly. Defaults to the Vite dev
 * server URL (localhost:5173), editable in the address bar.
 *
 * t3code-aligned capabilities, kept lean:
 *  - element picker: inject a self-contained picker script via
 *    webview.executeJavaScript — hover highlight + click to get CSS/XPath
 *  - screenshot: capturePage() in main (webview elements can't capturePage)
 *  - DevTools: open the webview's own webContents DevTools detached (main)
 *
 * <webview> runs in an isolated process (webviewTag enabled in main), so the
 * app preview can't reach this window's preload.
 */

const DEFAULT_URL = "http://localhost:5173";

/** Electron-specific webview methods not present on HTMLWebViewElement. */
interface WebviewLike {
	getURL(): string;
	getWebContentsId(): number;
	goBack(): void;
	goForward(): void;
	reload(): void;
	executeJavaScript(code: string): Promise<unknown>;
	addEventListener(type: string, cb: () => void): void;
	removeEventListener(type: string, cb: () => void): void;
}

export interface PickedElement {
	tag: string;
	text: string;
	css: string;
	xpath: string;
}

/**
 * Self-contained picker script (runs inside the guest page, no preload
 * needed). Hover = emerald outline + tooltip with the CSS path; click =
 * resolve with { tag, text, css, xpath }; Esc = resolve null. rAF-throttled
 * mousemove so picking never thrashes the guest page's layout.
 */
const PICK_SCRIPT = String.raw`(() => {
  if (window.__piPickActive) return null;
  window.__piPickActive = true;
  const cssPath = (el) => {
    if (el.id) return "#" + CSS.escape(el.id);
    const tid = el.getAttribute && el.getAttribute("data-testid");
    if (tid) return '[data-testid="' + tid + '"]';
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && n !== document.body) {
      let sel = n.tagName.toLowerCase();
      const cls = Array.from(n.classList).slice(0, 2).map((c) => "." + CSS.escape(c)).join("");
      if (cls) sel += cls;
      const parent = n.parentElement;
      if (parent) {
        const sibs = Array.from(parent.children).filter((c) => c.tagName === n.tagName);
        if (sibs.length > 1) sel += ":nth-child(" + (Array.from(parent.children).indexOf(n) + 1) + ")";
      }
      parts.unshift(sel);
      n = parent;
    }
    return parts.join(" > ");
  };
  const xpathOf = (el) => {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1) {
      let idx = 1;
      let sib = n.previousElementSibling;
      while (sib) { if (sib.tagName === n.tagName) idx++; sib = sib.previousElementSibling; }
      parts.unshift(n.tagName.toLowerCase() + "[" + idx + "]");
      n = n.parentElement;
    }
    return "/" + parts.join("/");
  };
  const palette = __PI_PICK_PALETTE__;
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:1.5px solid " + palette.accent + ";box-shadow:0 0 0 9999px color-mix(in srgb, " + palette.backdrop + " 18%, transparent);border-radius:2px;display:none";
  const tip = document.createElement("div");
  tip.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;background:" + palette.surface + ";color:" + palette.text + ";font:11px/1.5 ui-monospace,monospace;padding:3px 8px;border:1px solid " + palette.border + ";border-radius:6px;max-width:480px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:none";
  document.documentElement.appendChild(ov);
  document.documentElement.appendChild(tip);
  let cur = null;
  let raf = 0;
  const show = (x, y) => {
    raf = 0;
    if (window.__piPickCancel) return;
    const el = document.elementFromPoint(x, y);
    if (!el || el === cur || !el.isConnected) return;
    cur = el;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) { ov.style.display = "none"; tip.style.display = "none"; return; }
    ov.style.display = "block";
    ov.style.left = r.left + "px";
    ov.style.top = r.top + "px";
    ov.style.width = r.width + "px";
    ov.style.height = r.height + "px";
    const sel = cssPath(el);
    tip.textContent = el.tagName.toLowerCase() + "  " + sel;
    tip.style.display = "block";
    tip.style.left = Math.min(r.left, innerWidth - 490) + "px";
    tip.style.top = (r.top > 30 ? r.top - 28 : r.bottom + 6) + "px";
  };
  const onMove = (e) => {
    if (raf) return;
    const x = e.clientX, y = e.clientY;
    raf = requestAnimationFrame(() => show(x, y));
  };
  const onKey = (e) => { if (e.key === "Escape") cleanup(null); };
  const onClick = (e) => {
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    cleanup(el && el.isConnected ? { tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 120), css: cssPath(el), xpath: xpathOf(el) } : null);
  };
  const cleanup = (result) => {
    window.__piPickActive = false;
    window.__piPickCancel = false;
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    ov.remove(); tip.remove();
    if (window.__piPickResolve) { window.__piPickResolve(result); window.__piPickResolve = null; }
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
  return new Promise((res) => { window.__piPickResolve = res; });
})()`;

function pickerScript(): string {
	const style = getComputedStyle(document.documentElement);
	const palette = {
		accent: style.getPropertyValue("--accent-400").trim(),
		backdrop: style.getPropertyValue("--ink-950").trim(),
		surface: style.getPropertyValue("--ink-900").trim(),
		text: style.getPropertyValue("--ink-200").trim(),
		border: style.getPropertyValue("--ink-700").trim(),
	};
	return PICK_SCRIPT.replace("__PI_PICK_PALETTE__", JSON.stringify(palette));
}

/** Cancel snippet: trips the cancel flag and synthesizes Escape → cleanup(null). */
const PICK_CANCEL = String.raw`window.__piPickCancel = true; document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); true`;

/** Strip leading scheme for display, keep query/hash intact. */
function normalizeUrl(input: string): string {
	const t = input.trim();
	if (!t) return DEFAULT_URL;
	if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith("about:")) return t;
	return `http://${t}`;
}

export function BrowserSurface(): React.JSX.Element {
	const [url, setUrl] = useState(DEFAULT_URL);
	const [addr, setAddr] = useState(DEFAULT_URL);
	const [loading, setLoading] = useState(false);
	const wvRef = useRef<HTMLWebViewElement | null>(null);
	const [picking, setPicking] = useState(false);
	const [picked, setPicked] = useState<PickedElement | null>(null);
	const [copied, setCopied] = useState<"css" | "xpath" | null>(null);
	const [shot, setShot] = useState<string | null>(null);
	const [shotErr, setShotErr] = useState<string | null>(null);
	const pickToken = useRef(0);

	const wcId = (): number => {
		const wv = wvRef.current as WebviewLike | null;
		if (!wv) return -1;
		try {
			return wv.getWebContentsId();
		} catch {
			return -1;
		}
	};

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

	function navigate(target?: string): void {
		setUrl(normalizeUrl(target ?? addr));
		setAddr(normalizeUrl(target ?? addr));
	}

	async function startPick(): Promise<void> {
		const wv = wvRef.current as WebviewLike | null;
		if (!wv) return;
		const token = ++pickToken.current;
		setPicked(null);
		setPicking(true);
		try {
			const result = (await wv.executeJavaScript(
				pickerScript(),
			)) as PickedElement | null;
			if (token !== pickToken.current) return; // superseded / navigated away
			if (result) setPicked(result);
		} catch {
			/* page gone / webview not ready */
		} finally {
			if (token === pickToken.current) setPicking(false);
		}
	}

	function cancelPick(): void {
		pickToken.current++;
		const wv = wvRef.current as WebviewLike | null;
		if (wv) {
			try {
				void wv.executeJavaScript(PICK_CANCEL).catch(() => undefined);
			} catch {
				/* ignore */
			}
		}
		setPicking(false);
	}

	async function capture(): Promise<void> {
		const id = wcId();
		if (id < 0 || !window.pi) return;
		setShotErr(null);
		const res = await window.pi.browserCapture(id);
		if (res.ok) setShot(res.dataUrl);
		else setShotErr(res.error);
	}

	function openDevtools(): void {
		const id = wcId();
		if (id >= 0 && window.pi) void window.pi.browserDevtools(id);
	}

	function copy(kind: "css" | "xpath"): void {
		if (!picked) return;
		void navigator.clipboard.writeText(
			kind === "css" ? picked.css : picked.xpath,
		);
		setCopied(kind);
		setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1200);
	}

	useEscapeClose(!!shot, () => setShot(null));

	const toolbarBtn =
		"rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-500";

	return (
		<div className="flex h-full min-h-0 flex-col">
			{/* Address bar */}
			<div className="flex items-center gap-1.5 border-b border-ink-700/50 px-2 py-1.5">
				<button
					onClick={() => (wvRef.current as WebviewLike | null)?.goBack()}
					className={toolbarBtn}
					title="Back"
				>
					<IconArrowLeft size={13} />
				</button>
				<button
					onClick={() => (wvRef.current as WebviewLike | null)?.goForward()}
					className={toolbarBtn}
					title="Forward"
				>
					<IconArrowRight size={13} />
				</button>
				<button
					onClick={() => {
						if (loading) return;
						const wv = wvRef.current as WebviewLike | null;
						if (wv) {
							try {
								wv.reload();
							} catch {
								/* not ready */
							}
						}
					}}
					className={toolbarBtn}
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
						spellCheck={false}
						className="w-full bg-transparent font-mono text-[11px] text-ink-200 outline-none"
						placeholder="http://localhost:5173"
					/>
				</form>
				<button
					onClick={() => void startPick()}
					disabled={picking}
					className={`${toolbarBtn} ${picking ? "text-accent-300" : ""}`}
					title="Pick element (CSS/XPath)"
				>
					<IconCrosshair size={13} />
				</button>
				<button
					onClick={() => void capture()}
					className={toolbarBtn}
					title="Screenshot"
				>
					<IconCamera size={13} />
				</button>
				<button onClick={openDevtools} className={toolbarBtn} title="DevTools">
					<IconBug size={13} />
				</button>
			</div>

			{/* Picker hint bar */}
			{picking && (
				<div className="flex items-center gap-2 border-b border-accent-500/20 bg-accent-500/10 px-3 py-1 text-[11px] text-accent-200">
					<span className="flex-1">
						Click an element to pick it · Esc to cancel
					</span>
					<button
						onClick={cancelPick}
						className="rounded px-1.5 py-0.5 text-accent-300 transition-colors hover:bg-accent-500/20"
					>
						Cancel
					</button>
				</div>
			)}

			{/* Embedded webview */}
			<div className="relative min-h-0 flex-1 bg-ink-900">
				{url ? (
					<webview
						ref={wvRef}
						src={url}
						partition="persist:pi-plus-preview"
						allowpopups
						style={{ width: "100%", height: "100%" }}
					/>
				) : null}

				{/* Picked-element result card */}
				{picked && !picking && (
						<div className="surface-popover absolute right-2 bottom-2 left-2 z-40 p-2.5">
						<div className="mb-1.5 flex items-center gap-2">
							<span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] text-accent-300">
								{picked.tag}
							</span>
							<span
								className="min-w-0 flex-1 truncate text-[11px] text-ink-500"
								title={picked.text}
							>
								{picked.text || "(no text)"}
							</span>
							<button
								onClick={() => setPicked(null)}
								className="rounded p-0.5 text-ink-600 transition-colors hover:text-ink-300"
								title="Close"
							>
								<IconX size={12} />
							</button>
						</div>
						<div className="flex items-center gap-1.5 font-mono text-[11px]">
							<span className="shrink-0 text-[10px] text-ink-600">CSS</span>
							<span className="min-w-0 flex-1 truncate text-ink-200">
								{picked.css}
							</span>
							<button
								onClick={() => copy("css")}
								className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
								title="Copy CSS selector"
							>
								{copied === "css" ? (
									<IconCheck size={12} className="text-accent-400" />
								) : (
									<IconCopy size={12} />
								)}
							</button>
						</div>
						<div className="mt-1 flex items-center gap-1.5 font-mono text-[11px]">
							<span className="shrink-0 text-[10px] text-ink-600">XPATH</span>
							<span className="min-w-0 flex-1 truncate text-ink-200">
								{picked.xpath}
							</span>
							<button
								onClick={() => copy("xpath")}
								className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
								title="Copy XPath"
							>
								{copied === "xpath" ? (
									<IconCheck size={12} className="text-accent-400" />
								) : (
									<IconCopy size={12} />
								)}
							</button>
						</div>
					</div>
				)}
			</div>

			{/* Screenshot overlay */}
			{shot && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
					onClick={() => setShot(null)}
				>
						<div
							role="dialog"
							aria-modal="true"
							aria-labelledby="browser-screenshot-title"
							className="surface-dialog flex max-h-full max-w-full flex-col overflow-hidden"
						onClick={(e) => e.stopPropagation()}
					>
						<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
								<span id="browser-screenshot-title" className="flex-1 text-[11px] text-ink-400">
								Screenshot
							</span>
							<a
								href={shot}
								download={`browser-${Date.now()}.png`}
								className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-accent-300 transition-colors hover:bg-accent-500/15"
							>
								<IconDownload size={12} /> Save
							</a>
							<button
								onClick={() => setShot(null)}
								className="rounded p-0.5 text-ink-500 transition-colors hover:text-ink-300"
								title="Close"
							>
								<IconX size={12} />
							</button>
						</div>
						<img
							src={shot}
							alt="Browser screenshot"
							className="max-h-[70vh] w-auto object-contain"
						/>
					</div>
				</div>
			)}
			{shotErr && (
				<div className="border-t border-ink-700/50 px-3 py-1 text-[11px] text-err-400">
					Screenshot failed: {shotErr}
				</div>
			)}
		</div>
	);
}
