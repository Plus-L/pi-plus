import { IconArrowUp, IconSquare, IconPaperclip, IconBrain, IconChevronDown } from "@tabler/icons-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Current model label (composite "provider/id" shown in the bottom toolbar). */
  model: string;
  /** Opens the model picker dialog. */
  onOpenModelPicker: () => void;
  /** Sends the prompt (Cmd/Ctrl+Enter or Send button). */
  onSend: (text: string) => void;
  /** While true, the composer shows a stop button instead of send. */
  running?: boolean;
  onStop?: () => void;
  disabled?: boolean;
}

/**
 * Composer — t3code ChatComposer pattern: rounded-[20px] surface, prompt
 * editor on top, bottom toolbar (justify-between) with the model picker on
 * the left and send/attach on the right. Controlled: value lives in App so
 * HomePage suggestions can pre-fill it.
 */
export function Composer({ value, onChange, model, onOpenModelPicker, onSend, running, onStop, disabled }: Props): React.JSX.Element {
  const canSend = value.trim().length > 0 && !disabled;

  function handleSend(): void {
    if (!canSend) return;
    onSend(value.trim());
  }

  return (
    <div className="pointer-events-auto bg-gradient-to-t from-ink-950 via-ink-950/95 to-transparent px-4 pt-6 pb-3">
      <div className="mx-auto max-w-[760px]">
        {/* Surface: rounded-20px like t3code */}
        <div className="rounded-[20px] border border-ink-700 bg-ink-850 p-2 transition-colors shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_8px_24px_rgba(0,0,0,0.18)] focus-within:border-ink-600">
          {/* Prompt editor */}
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Ask anything, @tag files, / for commands"
            rows={Math.min(8, Math.max(1, value.split("\n").length))}
            className="max-h-48 w-full resize-none bg-transparent px-2 pt-1 pb-1.5 text-[13px] leading-relaxed text-ink-200 caret-accent-400 outline-none placeholder:text-ink-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handleSend();
              }
            }}
          />

          {/* Bottom toolbar (t3code data-chat-composer-footer) */}
          <div className="flex min-w-0 items-center justify-between gap-2 px-1 pt-1.5">
            {/* Left: model picker (ghost control like t3code ComposerControl) */}
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
              <button
                onClick={onOpenModelPicker}
                className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Select model"
              >
                <IconBrain size={13} className="text-ink-400" />
                <span className="max-w-[140px] truncate font-mono">{model || "no model"}</span>
                <IconChevronDown size={11} className="text-ink-600" />
              </button>
              <div className="mx-1 hidden h-4 w-px shrink-0 bg-ink-700 sm:block" />
              <button
                className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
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
                  className="flex h-7 items-center gap-1.5 rounded-md bg-ink-100 px-2.5 text-[11px] font-medium text-ink-900 transition-colors hover:bg-white"
                  title="Stop"
                >
                  <IconSquare size={12} fill="currentColor" />
                </button>
              ) : (
                <button
                  disabled={!canSend}
                  onClick={handleSend}
                  className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-all ${
                    canSend
                      ? "bg-ink-100 text-ink-900 hover:bg-white active:scale-[0.97]"
                      : "bg-ink-700 text-ink-500"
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
