import { useState } from "react";
import {
	IconX,
	IconSearch,
	IconChevronDown,
	IconBrain,
	IconPlus,
	IconCheck,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";

export interface ModelInfo {
	provider: string;
	id: string;
	contextWindow: number;
}

interface Props {
	open: boolean;
	onClose: () => void;
	/** Composite id "provider/id". */
	currentModel: string;
	onSelect: (compositeId: string) => void;
	models: ModelInfo[];
	thinkingLevel: string;
	onThinkingChange: (level: string) => void;
	thinkingLevels: string[];
}

const THINKING_LABEL: Record<string, string> = {
	off: "Off",
	minimal: "Minimal",
	low: "Low",
	medium: "Medium",
	high: "High",
	xhigh: "X-High",
	max: "Max",
};

const THINKING_DESC: Record<string, string> = {
	off: "No reasoning",
	minimal: "Minimal reasoning",
	low: "Light reasoning",
	medium: "Balanced",
	high: "Deep reasoning",
	xhigh: "Extended reasoning",
	max: "Maximum reasoning",
};

/** 1M tokens / 128K tokens / 200K tokens style label. */
function contextLabel(contextWindow: number): string {
	if (contextWindow >= 1_000_000)
		return `${Math.round(contextWindow / 1_000_000)}M tokens`;
	if (contextWindow >= 1000)
		return `${Math.round(contextWindow / 1000)}K tokens`;
	return `${contextWindow} tokens`;
}

/**
 * Model picker dialog — hermes ModelPickerDialog pattern: a dialog with a
 * cmdk-style search box and provider-grouped model list. Adds a thinking
 * (effort) selector, mirroring the model + effort pairing.
 *
 * Mounted persistently so AnimatePresence can run the exit animation; the
 * dialog body is a separate component so its search state resets per open.
 */
export function ModelPicker({
	open,
	onClose,
	currentModel,
	onSelect,
	models,
	thinkingLevel,
	onThinkingChange,
	thinkingLevels,
}: Props): React.JSX.Element {
	useEscapeClose(open, onClose);

	return (
		<AnimatePresence>
			{open && (
				<ModelPickerDialog
					onClose={onClose}
					currentModel={currentModel}
					onSelect={onSelect}
					models={models}
					thinkingLevel={thinkingLevel}
					onThinkingChange={onThinkingChange}
					thinkingLevels={thinkingLevels}
				/>
			)}
		</AnimatePresence>
	);
}

function ModelPickerDialog({
	onClose,
	currentModel,
	onSelect,
	models,
	thinkingLevel,
	onThinkingChange,
	thinkingLevels,
}: Omit<Props, "open">): React.JSX.Element {
	const [search, setSearch] = useState("");
	const reduce = useReducedMotion();

	const q = search.trim().toLowerCase();
	const providers = new Set(models.map((m) => m.provider));
	const currentLabel =
		models.find((m) => `${m.provider}/${m.id}` === currentModel)?.id ??
		currentModel;

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reduce ? 0 : 0.16 }}
			/* No backdrop-blur: the transcript keeps streaming under an open
			   modal, and a blurred scrim would re-composite the whole window on
			   every token. A 70% scrim reads the same at zero repaint cost. */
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
						: { type: "spring", stiffness: 480, damping: 38, mass: 0.9 }
				}
				className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Header */}
				<div className="border-b border-ink-700 px-4 py-3">
					<div className="flex items-center justify-between">
						<h2 className="text-[14px] font-medium text-ink-100">
							Select model
						</h2>
						<button
							onClick={onClose}
							className="flex h-6 w-6 items-center justify-center rounded text-ink-500 hover:bg-ink-700 hover:text-ink-200"
						>
							<IconX size={14} />
						</button>
					</div>
					<p className="mt-0.5 font-mono text-[11px] text-ink-500">
						current: {currentLabel || "none"}
					</p>
				</div>

				{/* Search */}
				<div className="flex items-center gap-2 border-b border-ink-700 px-3 py-2">
					<IconSearch size={13} className="shrink-0 text-ink-500" />
					<input
						autoFocus
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search models…"
						className="w-full bg-transparent text-[12px] text-ink-200 outline-none placeholder:text-ink-600"
					/>
				</div>

				{/* Model list, grouped by provider */}
				<div className="flex-1 overflow-y-auto py-1">
					{Array.from(providers).map((provider) => {
						const filtered = models.filter(
							(m) =>
								m.provider === provider &&
								(!q ||
									m.id.toLowerCase().includes(q) ||
									`${m.provider}/${m.id}`.toLowerCase().includes(q)),
						);
						if (filtered.length === 0) return null;
						return (
							<div key={provider}>
								<div className="px-4 pt-3 pb-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
									{provider}
								</div>
								{filtered.map((m) => {
									const composite = `${m.provider}/${m.id}`;
									const active = composite === currentModel;
									return (
										<button
											key={composite}
											onClick={() => {
												onSelect(composite);
												onClose();
											}}
											className={`flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-ink-700/40 ${
												active ? "bg-ink-700/40" : ""
											}`}
										>
											<div className="min-w-0 flex-1">
												<div
													className={`font-mono text-[13px] ${active ? "text-ink-100" : "text-ink-300"}`}
												>
													{m.id}
												</div>
												<div className="text-[11px] text-ink-600">
													{contextLabel(m.contextWindow)}
												</div>
											</div>
											{active && (
												<IconCheck
													size={13}
													className="shrink-0 text-accent-400"
												/>
											)}
										</button>
									);
								})}
							</div>
						);
					})}
					{models.length === 0 && (
						<div className="px-4 py-6 text-center text-[12px] text-ink-600">
							No models available
						</div>
					)}
				</div>

				{/* Footer: thinking level (effort) + add provider */}
				<div className="border-t border-ink-700 p-3">
					<div className="flex items-center justify-between gap-3">
						<div className="flex items-center gap-2">
							<IconBrain size={13} className="text-ink-500" />
							<span className="text-[12px] text-ink-300">Thinking effort</span>
							<div className="relative">
								<select
									value={thinkingLevel}
									onChange={(e) => onThinkingChange(e.target.value)}
									className="appearance-none rounded-md border border-ink-700 bg-ink-900 py-1 pr-6 pl-2 text-[12px] text-ink-200 outline-none hover:border-ink-600"
								>
									{thinkingLevels.map((l) => (
										<option key={l} value={l}>
											{THINKING_LABEL[l] ?? l}
										</option>
									))}
								</select>
								<IconChevronDown
									size={11}
									className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-ink-500"
								/>
							</div>
						</div>
						<button className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200">
							<IconPlus size={12} /> Add provider
						</button>
					</div>
					<div className="mt-1.5 pl-5 text-[11px] text-ink-600">
						{THINKING_DESC[thinkingLevel] ?? ""}
					</div>
				</div>
			</motion.div>
		</motion.div>
	);
}
