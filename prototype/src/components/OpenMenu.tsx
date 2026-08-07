import { useState, useEffect, useRef } from "react";
import { IconFolderOpen, IconChevronDown, IconCode, IconExternalLink, IconEye } from "@tabler/icons-react";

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
        className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
        title={`Open ${cwd}`}
      >
        <IconFolderOpen size={13} />
        <span className="hidden sm:inline">Open</span>
        <IconChevronDown size={11} className={`text-neutral-600 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute top-full left-0 z-50 mt-1 w-52 overflow-hidden rounded-lg border border-neutral-800 bg-[#12151b] py-1 shadow-2xl">
          <div className="flex items-center gap-1.5 px-3 pt-1.5 pb-1">
            <IconEye size={11} className="text-neutral-600" />
            <span className="truncate font-mono text-[10px] text-neutral-600">{cwd}</span>
          </div>
          <div className="mx-3 mb-1 h-px bg-neutral-800" />
          {OPEN_TARGETS.map((t) => (
            <button
              key={t.id}
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
            >
              <span className="text-neutral-500">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}