import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, FolderOpen } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { VSCodeIcon, CursorIcon } from "./brandIcons";

interface Props {
	/** Current working directory of the active session. */
	cwd: string;
}

type TargetId = "code" | "cursor" | "explorer";

const TARGETS: ReadonlyArray<{
	id: TargetId;
	label: string;
	icon: React.ReactNode;
	probe?: "code" | "cursor";
}> = [
	{ id: "code", label: "VS Code", icon: <VSCodeIcon size={14} />, probe: "code" },
	{ id: "cursor", label: "Cursor", icon: <CursorIcon size={14} />, probe: "cursor" },
	{ id: "explorer", label: "Explorer", icon: <FolderOpen size={14} /> },
];

const PREF_KEY = "pi-plus:preferred-open-target";

/**
 * Top-bar "Open" picker — t3code OpenInPicker dual-button pattern: the main
 * button opens the preferred target directly, the chevron opens a menu of
 * all targets. Editor CLI availability comes from main's 30s-cached probe;
 * unavailable targets show disabled with a hint.
 */
export function OpenMenu({ cwd }: Props): React.JSX.Element {
	const [open, setOpen] = useState(false);
	const [preferred, setPreferred] = useState<TargetId>(
		() => (localStorage.getItem(PREF_KEY) as TargetId) || "code",
	);
	const [probes, setProbes] = useState<Record<string, boolean>>({});
	const ref = useRef<HTMLDivElement>(null);
	const reduce = useReducedMotion();

	useEffect(() => {
		let alive = true;
		void Promise.all(
			TARGETS.filter((t) => t.probe).map(async (t) => {
				const res = await window.pi?.probeCommand(t.probe as "code" | "cursor");
				if (alive && res) setProbes((p) => ({ ...p, [t.id]: res.ok }));
			}),
		);
		return () => {
			alive = false;
		};
	}, []);

	useEffect(() => {
		if (!open) return;
		const onClick = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("mousedown", onClick);
		return () => document.removeEventListener("mousedown", onClick);
	}, [open]);

	const openTarget = useCallback(
		async (id: TargetId) => {
			if (!window.pi) return;
			setOpen(false);
			setPreferred(id);
			localStorage.setItem(PREF_KEY, id);
			if (id === "explorer") {
				void window.pi.openPath(cwd);
			} else {
				const res = await window.pi.openEditor(id, cwd);
				if (!res.ok) setProbes((p) => ({ ...p, [id]: false }));
			}
		},
		[cwd],
	);

	const primary = TARGETS.find((t) => t.id === preferred) ?? TARGETS[0];
	const primaryDisabled =
		primary.probe !== undefined && probes[primary.id] === false;

	return (
		<div ref={ref} className="relative flex items-center">
			{/* Main button: open preferred target directly */}
			<button
				onClick={() => void openTarget(primary.id)}
				disabled={primaryDisabled}
				className="flex h-7 items-center gap-1.5 rounded-l-md border border-ink-700/60 bg-ink-850 px-2.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
				title={`Open ${cwd} in ${primary.label}`}
			>
				<span className={primary.probe ? "text-ink-400" : "text-ink-500"}>
					{primary.icon}
				</span>
				<span className="hidden sm:inline">Open</span>
			</button>

			{/* Chevron button: choose a target */}
			<button
				onClick={() => setOpen((v) => !v)}
				className="flex h-7 w-7 items-center justify-center rounded-r-md border border-l-0 border-ink-700/60 bg-ink-850 text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
				title="Open in…"
			>
				<ChevronDown
					size={12}
					className={`transition-transform ${open ? "rotate-180" : ""}`}
				/>
			</button>

			<AnimatePresence>
				{open && (
					<motion.div
						initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
						animate={{ opacity: 1, y: 0, scale: 1 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
						transition={
							reduce
								? { duration: 0 }
								: { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
						}
						style={{ transformOrigin: "0 0" }}
						className="absolute top-full left-0 z-50 mt-1 w-48 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
					>
						<p className="truncate px-3 py-1.5 font-mono text-[10px] text-ink-600">
							{cwd}
						</p>
						<div className="mx-3 mb-1 h-px bg-ink-700" />
						{TARGETS.map((t) => {
							const unavailable =
								t.probe !== undefined && probes[t.id] === false;
							return (
								<button
									key={t.id}
									disabled={unavailable}
									onClick={() => void openTarget(t.id)}
									className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:cursor-not-allowed disabled:text-ink-600"
									title={
										unavailable && t.probe
											? `未检测到 ${t.label} CLI（${t.probe}）`
											: undefined
									}
								>
									<span
										className={
											t.probe ? "text-ink-400" : "text-ink-500"
										}
									>
										{t.icon}
									</span>
									{t.label}
									{preferred === t.id && (
										<span className="ml-auto text-[10px] text-ink-600">
											preferred
										</span>
									)}
								</button>
							);
						})}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
