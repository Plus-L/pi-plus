import type { UiBlock } from "../transcript";

const ROLE_META: Record<string, { label: string; align: string; chip: string }> = {
  user: { label: "You", align: "items-end", chip: "bg-[#1f6feb]" },
  assistant: { label: "pi", align: "items-start", chip: "bg-[#238636]" },
};

export function MessageBlock({ block }: { block: Extract<UiBlock, { kind: "message" }> }): React.JSX.Element {
  const meta = ROLE_META[block.role] ?? ROLE_META.assistant!;
  return (
    <div className={`mb-3 flex flex-col ${meta.align}`}>
      <div className="flex items-center gap-2 text-xs text-[#8b949e]">
        <span className={`rounded px-1.5 py-0.5 font-medium text-white ${meta.chip}`}>{meta.label}</span>
        {block.streaming && <span className="animate-pulse">…</span>}
      </div>
      <div className="mt-1 max-w-[85%] whitespace-pre-wrap rounded-lg bg-[#161b22] px-3 py-2 text-sm">
        {block.text || "\u200b"}
      </div>
    </div>
  );
}