import { useState } from "react";
import { IconArrowUp, IconSquare, IconPaperclip, IconBrain, IconChevronDown } from "@tabler/icons-react";

interface Props {
  /** Current model label (provider icon + name shown in the bottom toolbar). */
  model: string;
  /** Opens the model picker dialog. */
  onOpenModelPicker: () => void;
  /** While true, the composer shows a stop button instead of send. */
  running?: boolean;
  onStop?: () => void;
}

/**
 * Composer — t3code ChatComposer pattern: rounded-[20px] surface, prompt
 * editor on top, bottom toolbar (justify-between) with the model picker on
 * the left and send/attach on the right.
 */
export function Composer({ model, onOpenModelPicker, running, onStop }: Props): React.JSX.Element {
  const [value, setValue] = useState("");
  const canSend = value.trim().length > 0;

  return (
    <div className="pointer-events-auto bg-gradient-to-t from-[#0d0f13] via-[#0d0f13]/95 to-transparent px-4 pt-6 pb-3">
      <div className="mx-auto max-w-[760px]">
        {/* Surface: rounded-20px like t3code */}
        <div className="rounded-[20px] border border-neutral-800 bg-[#12151b] p-2 shadow-2xl transition-colors focus-within:border-neutral-600">
          {/* Prompt editor */}
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask anything, @tag files, / for commands"
            rows={Math.min(8, Math.max(1, value.split("\n").length))}
            className="max-h-48 w-full resize-none bg-transparent px-2 pt-1 pb-1.5 text-[13px] text-neutral-200 outline-none placeholder:text-neutral-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setValue("");
              }
            }}
          />

          {/* Bottom toolbar (t3code data-chat-composer-footer) */}
          <div className="flex min-w-0 items-center justify-between gap-2 px-1 pt-1.5">
            {/* Left: model picker (ghost control like t3code ComposerControl) */}
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
              <button
                onClick={onOpenModelPicker}
                className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                title="Select model"
              >
                <IconBrain size={13} className="text-neutral-400" />
                <span className="max-w-[140px] truncate font-mono">{model}</span>
                <IconChevronDown size={11} className="text-neutral-600" />
              </button>
              <div className="mx-1 hidden h-4 w-px shrink-0 bg-neutral-800 sm:block" />
              <button
                className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                title="Attach files"
              >
                <IconPaperclip size={13} />
              </button>
            </div>

            {/* Right: send / stop */}
            <div className="flex shrink-0 items-center gap-1.5">
              {running ? (
                <button
                  onClick={onStop}
                  className="flex h-7 items-center gap-1.5 rounded-md bg-neutral-100 px-2.5 text-[11px] font-medium text-neutral-900 transition-colors hover:bg-neutral-300"
                  title="Stop"
                >
                  <IconSquare size={12} fill="currentColor" />
                </button>
              ) : (
                <button
                  disabled={!canSend}
                  onClick={() => setValue("")}
                  className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-all ${
                    canSend
                      ? "bg-neutral-100 text-neutral-900 hover:bg-neutral-300 active:scale-95"
                      : "bg-neutral-800 text-neutral-500"
                  }`}
                  title="Send (⌘ Enter)"
                >
                  Send
                  <IconArrowUp size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}