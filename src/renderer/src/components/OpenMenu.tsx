import { useState, useEffect, useRef } from "react";
import { IconFolderOpen, IconChevronDown, IconCode, IconExternalLink, IconEye } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

interface Props {
  /** Current working directory of the active session. */
  cwd: string;
}

const OPEN_TARGETS = [
  { id: "vscode", label: "VS Code", icon: <IconCode size={14} /> },
  { id: "cursor", label: "Cursor", icon: <IconCode size={14} /> },
  { id: "finder", label: "System Explorer", icon: <IconFolderOpen size={14} /> },
  { id: "browser", label: "Open in Browser", icon: <IconExternalLink size={14} /> },
];

/**
 * Top-bar "Open" picker — t3code OpenInPicker pattern: a ghost button
 * (folder icon + label + chevron) opening a menu of targets to open the
 * project directory in (editors, file explorer, browser).
 */
export function OpenMenu({ cwd }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] text-ink-400 transition-colors hover:bg-ink-700 hover:text-ink-200"
        title={`Open ${cwd}`}
      >
        <IconFolderOpen size={13} />
        <span className="hidden sm:inline">Open</span>
        <IconChevronDown size={11} className={`text-ink-600 transition-transform ${open ? "rotate-180" : ""}`} />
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
            className="absolute top-full left-0 z-50 mt-1 w-52 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
          >
            <div className="flex items-center gap-1.5 px-3 pt-1.5 pb-1">
              <IconEye size={11} className="text-ink-600" />
              <span className="truncate font-mono text-[10px] text-ink-600">{cwd}</span>
            </div>
            <div className="mx-3 mb-1 h-px bg-ink-700" />
            {OPEN_TARGETS.map((t) => (
              <button
                key={t.id}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100"
              >
                <span className="text-ink-500">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}