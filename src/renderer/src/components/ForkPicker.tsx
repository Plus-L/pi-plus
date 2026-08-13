import { useEffect, useState } from "react";
import { IconX, IconGitFork, IconSearch } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";

interface ForkMessage {
	entryId: string;
	text: string;
}

interface Props {
	open: boolean;
	onClose: () => void;
	/** Called with the chosen entryId; resolves to the continuation text pi
	 *  returns (pre-filled into the composer) or null if fork was cancelled. */
	onFork: (
		entryId: string,
	) => Promise<{ text: string; cancelled: boolean } | null>;
	/** Pre-fill the composer with the continuation text pi returns on fork. */
	onPrefill: (text: string) => void;
}

/**
 * Fork picker — a centered dialog (mirrors ModelPicker) listing the messages
 * available for forking (from pi getForkMessages). Selecting one forks the
 * session from that point; pi pivots the session onto a new branch and returns
 * a continuation prompt that we pre-fill into the composer.
 *
 * Persistently mounted so AnimatePresence can run the exit animation; the body
 * is a separate component so its search + fetch state reset per open.
 */
export function ForkPicker({ open, onClose, onFork, onPrefill }: Props) {
	useEscapeClose(open, onClose);
	return (
		<AnimatePresence>
			{open && (
				<ForkPickerDialog
					onClose={onClose}
					onFork={onFork}
					onPrefill={onPrefill}
				/>
			)}
		</AnimatePresence>
	);
}

function ForkPickerDialog({
	onClose,
	onFork,
	onPrefill,
}: Omit<Props, "open">) {
	const [items, setItems] = useState<ForkMessage[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [search, setSearch] = useState("");
	const [busyId, setBusyId] = useState<string | null>(null);
	const reduce = useReducedMotion();

	// Fetch the forkable message list each time the dialog opens.
	useEffect(() => {
		if (!window.pi) {
			setLoading(false);
			return;
		}
		setLoading(true);
		setError(null);
		setSearch("");
		window.pi
			.getForkMessages()
			.then((list) => {
				setItems(list ?? []);
				setLoading(false);
			})
			.catch((e: unknown) => {
				setError(e instanceof Error ? e.message : String(e));
				setLoading(false);
			});
	}, []);

	const q = search.trim().toLowerCase();
	const filtered = q
		? items.filter((m) => m.text.toLowerCase().includes(q))
		: items;

	async function pick(entryId: string): Promise<void> {
		setBusyId(entryId);
		try {
			const r = await onFork(entryId);
			if (r && !r.cancelled) {
				// Pre-fill the composer with pi's continuation prompt, then close.
				if (r.text) onPrefill(r.text);
			}
			// cancelled → leave the picker open (silent) so the user can retry.
			else if (r?.cancelled) {
				setBusyId(null);
				return;
			}
			onClose();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			setBusyId(null);
		}
	}

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reduce ? 0 : 0.16 }}
			/* No backdrop-blur: the transcript streams under an open modal; a blur
			   would re-composite every token. Solid scrim, zero repaint cost. */
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
			onClick={onClose}
		>
			<motion.div
				initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
				transition={
					reduce
						? { duration: 0 }
						: { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
				}
				className="flex max-h-[70vh] w-[480px] max-w-[90vw] flex-col overflow-hidden rounded-[12px] border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Header */}
				<div className="flex items-center gap-2 border-b border-ink-700/50 px-4 py-3">
					<IconGitFork size={15} className="shrink-0 text-accent-400" />
					<span className="text-[13px] font-medium text-ink-100">
						Fork from message
					</span>
					<button
						onClick={onClose}
						className="ml-auto rounded p-1 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
						aria-label="Close"
					>
						<IconX size={15} />
					</button>
				</div>

				{/* Search */}
				{items.length > 0 && (
					<div className="border-b border-ink-700/50 px-3 py-2">
						<div className="flex h-8 items-center gap-1.5 rounded-md border border-ink-700/60 bg-ink-850 px-2.5">
							<IconSearch size={13} className="shrink-0 text-ink-500" />
							<input
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								placeholder="Search messages…"
								className="w-full min-w-0 flex-1 bg-transparent text-[12px] text-ink-100 placeholder:text-ink-500 focus:outline-none"
							/>
						</div>
					</div>
				)}

				{/* Body */}
				<div className="min-h-0 flex-1 overflow-y-auto p-1.5">
					{error ? (
						<div className="px-3 py-4 text-center text-[12px] text-err-400">
							{error}
						</div>
					) : loading ? (
						<div className="flex items-center justify-center gap-2 py-8 text-[12px] text-ink-500">
							<IconGitFork size={16} className="animate-pulse" />
							Loading messages…
						</div>
					) : filtered.length === 0 ? (
						<div className="px-3 py-8 text-center text-[12px] text-ink-500">
							{items.length === 0
								? "No messages to fork from yet."
								: "No messages match your search."}
						</div>
					) : (
						filtered.map((m) => (
							<button
								key={m.entryId}
								onClick={() => void pick(m.entryId)}
								disabled={busyId !== null}
								className="group flex w-full items-start gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
							>
								<IconGitFork
									size={13}
									className="mt-0.5 shrink-0 text-ink-600 group-hover:text-accent-400"
								/>
								<span className="min-w-0 flex-1">
									<span className="block text-[12px] leading-relaxed text-ink-200 line-clamp-2">
										{m.text.trim() || "(empty message)"}
									</span>
								</span>
							</button>
						))
					)}
				</div>

				{/* Footer */}
				<div className="border-t border-ink-700/50 px-3 py-2 text-[11px] text-ink-500">
					Forking creates a new branch from the chosen message; your original
					thread is preserved.
				</div>
			</motion.div>
		</motion.div>
	);
}
