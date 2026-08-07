import { useState } from "react";
import { IconArrowUp, IconSquare, IconPaperclip } from "@tabler/icons-react";

interface Props {
  disabled?: boolean;
}

/**
 * Message composer. Cmd+Enter sends, Shift+Enter newline.
 * Stop button shows here while streaming (set disabled + showStop externally
 * in the real build; prototype keeps it simple).
 */
export function Composer({ disabled }: Props): React.JSX.Element {
  const [value, setValue] = useState("");

  return (
    <div className="pointer-events-auto bg-gradient-to-t from-[#0d0f13] via-[#0d0f13]/95 to-transparent px-4 pt-6 pb-3">
      <div className="mx-auto max-w-[760px]">
        <div className="flex items-end gap-2 rounded-xl border border-neutral-800 bg-[#12151b] p-2 shadow-2xl transition-colors focus-within:border-neutral-600">
          <button className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-300">
            <IconPaperclip size={16} />
          </button>
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask pi to fix a bug, add a feature…"
            rows={Math.min(8, Math.max(1, value.split("\n").length))}
            className="max-h-48 flex-1 resize-none bg-transparent px-1 py-1.5 text-[13px] text-neutral-200 outline-none placeholder:text-neutral-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setValue("");
              }
            }}
          />
          {disabled ? (
            <button className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-900 transition-transform active:scale-95">
              <IconSquare size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all ${
                value.trim()
                  ? "bg-neutral-100 text-neutral-900 hover:bg-neutral-300 active:scale-95"
                  : "bg-neutral-800 text-neutral-500"
              }`}
              onClick={() => setValue("")}
            >
              <IconArrowUp size={16} />
            </button>
          )}
        </div>
        <div className="mt-1.5 flex justify-center gap-4 text-[10px] text-neutral-600">
          <span>
            <kbd className="rounded border border-neutral-800 bg-neutral-900 px-1 font-mono">⌘</kbd>{" "}
            <kbd className="rounded border border-neutral-800 bg-neutral-900 px-1 font-mono">Enter</kbd> send
          </span>
          <span>
            <kbd className="rounded border border-neutral-800 bg-neutral-900 px-1 font-mono">⇧</kbd>{" "}
            <kbd className="rounded border border-neutral-800 bg-neutral-900 px-1 font-mono">Enter</kbd> newline
          </span>
        </div>
      </div>
    </div>
  );
}