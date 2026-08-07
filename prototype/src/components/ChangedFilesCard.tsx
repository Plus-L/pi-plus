import { IconFileDiff, IconChevronRight } from "@tabler/icons-react";

interface Props {
  files: { path: string; additions: number; deletions: number }[];
  onOpen: (path: string) => void;
}

/**
 * Per-turn "changed files" summary card (t3code ChangedFilesTree pattern).
 * Lists what the agent touched + add/del stats.
 */
export function ChangedFilesCard({ files, onOpen }: Props): React.JSX.Element {
  if (files.length === 0) return <></>;
  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-neutral-800/70">
      <div className="flex items-center gap-2 bg-neutral-900/40 px-3 py-2">
        <IconFileDiff size={14} className="text-neutral-400" />
        <span className="text-[12px] font-medium text-neutral-300">Changed files</span>
        <span className="ml-auto text-[11px] text-neutral-500">
          {files.length} file{files.length > 1 ? "s" : ""}
        </span>
      </div>
      {files.map((f) => (
        <button
          key={f.path}
          onClick={() => onOpen(f.path)}
          className="group flex w-full items-center gap-2 border-t border-neutral-800/70 px-3 py-1.5 text-left transition-colors hover:bg-neutral-800/30"
        >
          <IconChevronRight size={12} className="text-neutral-600 transition-transform group-hover:translate-x-0.5" />
          <span className="truncate font-mono text-[12px] text-neutral-300">{f.path}</span>
          <span className="ml-auto flex shrink-0 gap-2 font-mono text-[11px]">
            <span className="text-emerald-400">+{f.additions}</span>
            <span className="text-red-400">−{f.deletions}</span>
          </span>
        </button>
      ))}
    </div>
  );
}