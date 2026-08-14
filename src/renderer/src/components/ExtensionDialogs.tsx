import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SPRINGS } from "../motionTokens";
import {
	IconAlertTriangle,
	IconCircleCheck,
	IconX,
} from "@tabler/icons-react";
import { useEscapeClose } from "./useEscapeClose";
import type { ExtensionUIRequest, ExtensionUIResponse } from "../env";

/** A notify toast (fire-and-forget; no response expected). */
interface Toast {
	id: string;
	message: string;
	notifyType?: "info" | "warning" | "error";
}

interface Props {
	/** The pending interactive request to show (most recent first), or null. */
	request: ExtensionUIRequest | null;
	/** Fire-and-forget notifications from extensions (notify method). */
	toasts: Toast[];
	/** Send a response back to the engine (writes extension_ui_response). */
	respond: (response: ExtensionUIResponse) => void;
	/** Dismiss a toast by id (after its timeout). */
	dismissToast: (id: string) => void;
}

/**
 * Extension UI bridge — renders interactive requests (confirm/select/input/
 * editor) that pi extensions emit at runtime, and sends the answer back to the
 * engine via respond(). Without this, installed skills/extensions are
 * discoverable (getCommands) but can't ask the user anything — so they stall.
 *
 * Mirrors the centered-dialog pattern (ModelPicker/ForkPicker): solid scrim
 * (no backdrop-blur — the transcript streams under it), transform/opacity
 * animation only, Escape/click-outside cancels. Only ONE interactive request
 * is shown at a time (the head of the App-side queue).
 *
 * Memoized: request/toasts/respond/dismissToast are all referentially stable
 * during streaming, so a token never re-renders the modal or the toasts.
 */
export const ExtensionDialogs = memo(function ExtensionDialogs({
	request,
	toasts,
	respond,
	dismissToast,
}: Props): React.JSX.Element {
	const interactive =
		request &&
		(request.method === "confirm" ||
			request.method === "select" ||
			request.method === "input" ||
			request.method === "editor")
			? request
			: null;
	useEscapeClose(interactive !== null, () => {
		if (interactive) respond(cancelled(interactive.id));
	});

	return (
		<>
			{/* Interactive request modal */}
			<AnimatePresence>
				{interactive && (
					<RequestModal
						key={interactive.id}
						request={interactive}
						respond={respond}
					/>
				)}
			</AnimatePresence>

			{/* Notify toasts — bottom-right stack, auto-dismiss in App. */}
			<div className="pointer-events-none fixed bottom-10 right-4 z-[60] flex flex-col items-end gap-2">
				<AnimatePresence>
					{toasts.map((t) => (
						<ToastItem key={t.id} toast={t} id={t.id} onDismiss={dismissToast} />
					))}
				</AnimatePresence>
			</div>
		</>
	);
});

function cancelled(id: string): ExtensionUIResponse {
	return { type: "extension_ui_response", id, cancelled: true };
}

function RequestModal({
	request,
	respond,
}: {
	request: Extract<
		ExtensionUIRequest,
		{ method: "confirm" | "select" | "input" | "editor" }
	>;
	respond: (response: ExtensionUIResponse) => void;
}): React.JSX.Element {
	const reduce = useReducedMotion();

	function close(r: ExtensionUIResponse): void {
		respond(r);
	}

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reduce ? 0 : 0.16 }}
			/* No backdrop-blur: transcript streams under the modal; a blur would
			   re-composite every token. Solid scrim, zero repaint cost. */
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
			onClick={() => close(cancelled(request.id))}
		>
			<motion.div
				initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
				transition={
					reduce
						? { duration: 0 }
						: SPRINGS.pop
				}
				className="flex max-h-[80vh] w-[460px] max-w-[90vw] flex-col overflow-hidden rounded-[12px] border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
				onClick={(e) => e.stopPropagation()}
			>
				{request.method === "confirm" && (
					<ConfirmBody request={request} close={close} />
				)}
				{request.method === "select" && (
					<SelectBody request={request} close={close} />
				)}
				{request.method === "input" && (
					<InputBody request={request} close={close} />
				)}
				{request.method === "editor" && (
					<EditorBody request={request} close={close} />
				)}
			</motion.div>
		</motion.div>
	);
}

type Closer = (r: ExtensionUIResponse) => void;

function Header({ title, onCancel }: { title: string; onCancel: () => void }) {
	return (
		<div className="flex items-center gap-2 border-b border-ink-700/50 px-4 py-3">
			<span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-100">
				{title}
			</span>
			<button
				onClick={onCancel}
				className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
				aria-label="Cancel"
			>
				<IconX size={15} />
			</button>
		</div>
	);
}

function ConfirmBody({
	request,
	close,
}: {
	request: Extract<ExtensionUIRequest, { method: "confirm" }>;
	close: Closer;
}) {
	return (
		<>
			<Header title={request.title} onCancel={() => close(cancelled(request.id))} />
			<div className="px-4 py-3 text-[13px] leading-relaxed text-ink-300">
				{request.message}
			</div>
			<div className="flex justify-end gap-2 border-t border-ink-700/50 px-3 py-2.5">
				<button
					onClick={() => close({ type: "extension_ui_response", id: request.id, confirmed: false })}
					className="rounded-md border border-ink-700 px-3 py-1.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700"
				>
					No
				</button>
				<button
					onClick={() => close({ type: "extension_ui_response", id: request.id, confirmed: true })}
					className="rounded-md bg-accent-500 px-3 py-1.5 text-[12px] font-medium text-ink-950 transition-colors hover:bg-accent-400"
				>
					Yes
				</button>
			</div>
		</>
	);
}

function SelectBody({
	request,
	close,
}: {
	request: Extract<ExtensionUIRequest, { method: "select" }>;
	close: Closer;
}) {
	const [active, setActive] = useState(0);
	useEffect(() => {
		setActive(0);
	}, [request.id]);
	return (
		<>
			<Header title={request.title} onCancel={() => close(cancelled(request.id))} />
			<div className="min-h-0 flex-1 overflow-y-auto p-1.5">
				{request.options.length === 0 ? (
					<div className="px-3 py-4 text-center text-[12px] text-ink-500">
						No options
					</div>
				) : (
					request.options.map((opt, i) => (
						<button
							key={`${opt}-${i}`}
							onClick={() =>
								close({ type: "extension_ui_response", id: request.id, value: opt })
							}
							onMouseEnter={() => setActive(i)}
							className={`block w-full rounded-[8px] px-2.5 py-2 text-left text-[12px] transition-colors ${
								active === i ? "bg-ink-800 text-ink-100" : "text-ink-300 hover:bg-ink-800"
							}`}
						>
							{opt}
						</button>
					))
				)}
			</div>
		</>
	);
}

function InputBody({
	request,
	close,
}: {
	request: Extract<ExtensionUIRequest, { method: "input" }>;
	close: Closer;
}) {
	const [value, setValue] = useState("");
	const ref = useRef<HTMLInputElement>(null);
	useEffect(() => {
		ref.current?.focus();
	}, []);
	return (
		<>
			<Header title={request.title} onCancel={() => close(cancelled(request.id))} />
			<form
				onSubmit={(e) => {
					e.preventDefault();
					close({ type: "extension_ui_response", id: request.id, value });
				}}
				className="px-4 py-3"
			>
				<input
					ref={ref}
					value={value}
					onChange={(e) => setValue(e.target.value)}
					placeholder={request.placeholder ?? ""}
					className="w-full rounded-md border border-ink-700 bg-ink-850 px-2.5 py-2 text-[13px] text-ink-100 outline-none focus:border-accent-500"
				/>
			</form>
			<div className="flex justify-end gap-2 border-t border-ink-700/50 px-3 py-2.5">
				<button
					onClick={() => close(cancelled(request.id))}
					className="rounded-md border border-ink-700 px-3 py-1.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700"
				>
					Cancel
				</button>
				<button
					onClick={() =>
						close({ type: "extension_ui_response", id: request.id, value })
					}
					className="rounded-md bg-accent-500 px-3 py-1.5 text-[12px] font-medium text-ink-950 transition-colors hover:bg-accent-400"
				>
					Submit
				</button>
			</div>
		</>
	);
}

function EditorBody({
	request,
	close,
}: {
	request: Extract<ExtensionUIRequest, { method: "editor" }>;
	close: Closer;
}) {
	const [value, setValue] = useState(request.prefill ?? "");
	const ref = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		ref.current?.focus();
	}, []);
	return (
		<>
			<Header title={request.title} onCancel={() => close(cancelled(request.id))} />
			<textarea
				ref={ref}
				value={value}
				onChange={(e) => setValue(e.target.value)}
				className="min-h-[140px] flex-1 resize-none bg-transparent px-4 py-3 font-mono text-[12px] leading-relaxed text-ink-100 outline-none"
			/>
			<div className="flex justify-end gap-2 border-t border-ink-700/50 px-3 py-2.5">
				<button
					onClick={() => close(cancelled(request.id))}
					className="rounded-md border border-ink-700 px-3 py-1.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700"
				>
					Cancel
				</button>
				<button
					onClick={() =>
						close({ type: "extension_ui_response", id: request.id, value })
					}
					className="rounded-md bg-accent-500 px-3 py-1.5 text-[12px] font-medium text-ink-950 transition-colors hover:bg-accent-400"
				>
					Submit
				</button>
			</div>
		</>
	);
}

function ToastItem({
	toast,
	id,
	onDismiss,
}: {
	toast: Toast;
	/** The toast's own id — passed separately so the effect deps stay stable
	 *  (an inline `() => onDismiss(t.id)` closure would reset the timer on
	 *  every render, so a toast would never auto-dismiss while streaming). */
	id: string;
	onDismiss: (id: string) => void;
}): React.JSX.Element {
	const reduce = useReducedMotion();
	// Auto-dismiss after 4s (info/warning) / 6s (error).
	const ttl = toast.notifyType === "error" ? 6000 : 4000;
	useEffect(() => {
		const t = setTimeout(() => onDismiss(id), ttl);
		return () => clearTimeout(t);
	}, [ttl, id, onDismiss]);
	const Icon =
		toast.notifyType === "error"
			? IconAlertTriangle
			: toast.notifyType === "warning"
				? IconAlertTriangle
				: IconCircleCheck;
	const tint =
		toast.notifyType === "error"
			? "border-err-500/40 text-err-300"
			: toast.notifyType === "warning"
				? "border-warn-500/40 text-warn-300"
				: "border-ink-700 text-ink-200";
	const iconColor =
		toast.notifyType === "error"
			? "text-err-400"
			: toast.notifyType === "warning"
				? "text-warn-400"
				: "text-accent-400";
	return (
		<motion.div
			initial={reduce ? false : { opacity: 0, x: 24 }}
			animate={{ opacity: 1, x: 0 }}
			exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
			transition={reduce ? { duration: 0 } : SPRINGS.glide}
			className={`pointer-events-auto flex max-w-[320px] items-start gap-2 rounded-[8px] border bg-ink-900 px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.3)] ${tint}`}
			role={toast.notifyType === "error" ? "alert" : "status"}
		>
			<Icon size={14} className={`mt-0.5 shrink-0 ${iconColor}`} />
			<span className="min-w-0 flex-1 text-[12px] leading-relaxed">
				{toast.message}
			</span>
			<button
				onClick={() => onDismiss(id)}
				className="shrink-0 rounded p-0.5 text-ink-500 transition-colors hover:text-ink-200"
				aria-label="Dismiss"
			>
				<IconX size={12} />
			</button>
		</motion.div>
	);
}
