import { IconFileDiff, IconChevronRight } from "@tabler/icons-react";

interface Props {
  files: { path: string }[];
  onOpen: (path: string) => void;
}

/**
 * Per-turn "changed files" summary card. Lists files the agent touched.
 * Real transcript has no add/del stats, so we degrade to plain paths —
 * when stats exist in future, draw +N/−N with accent/err.
 */
export function ChangedFilesCard({ files, onOpen }: Props): React.JSX.Element {
  if (files.length === 0) return <></>;
  return (
    <div className="mb-2 max-w-[85%] overflow-hidden rounded-lg border border-ink-700/60 bg-ink-900/50">
      <div className="flex items-center gap-2 px-3 py-2">
        <IconFileDiff size={14} className="text-ink-400" />
        <span className="text-[12px] font-medium text-ink-300">Changed files</span>
        <span className="ml-auto font-mono text-[11px] text-ink-500">
          {files.length} file{files.length > 1 ? "s" : ""}
        </span>
      </div>
      {files.map((f) => (
        <button
          key={f.path}
          onClick={() => onOpen(f.path)}
          className="group flex w-full items-center gap-2 border-t border-ink-700/60 px-3 py-1.5 text-left transition-colors hover:bg-ink-800/40"
        >
          <IconChevronRight size={12} className="text-ink-600 transition-all group-hover:translate-x-0.5 group-hover:text-ink-400" />
          <span className="truncate font-mono text-[12px] text-ink-300 transition-colors group-hover:text-ink-100">
            {f.path}
          </span>
        </button>
      ))}
    </div>
  );
}
