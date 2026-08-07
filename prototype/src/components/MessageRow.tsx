import type { MockMessage } from "../mock";
import { ThinkingBlock } from "./ThinkingBlock";
import { ToolCard } from "./ToolCard";
import { ChangedFilesCard } from "./ChangedFilesCard";

interface Props {
  message: MockMessage;
  onOpenDiff: (path: string) => void;
}

function Markdown({ text }: { text: string }): React.JSX.Element {
  // Prototype: minimal inline markdown (bold, code, lists). Full markdown
  // renderer + shiki highlighting lands in the real build.
  const lines = text.split("\n");
  return (
    <div className="text-[13px] leading-relaxed text-neutral-300">
      {lines.map((line, i) => {
        if (line.startsWith("**") && line.endsWith("**")) {
          return (
            <p key={i} className="font-medium text-neutral-100">
              {line.slice(2, -2)}
            </p>
          );
        }
        if (/^[-•] /.test(line)) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-neutral-600">•</span>
              <span>{line.replace(/^[-•] /, "")}</span>
            </div>
          );
        }
        return (
          <p key={i} className={line === "" ? "h-2" : ""}>
            {line}
          </p>
        );
      })}
    </div>
  );
}

export function MessageRow({ message, onOpenDiff }: Props): React.JSX.Element {
  if (message.role === "user") {
    return (
      <div className="mb-6 flex justify-end">
        <div className="max-w-[85%] rounded-xl bg-neutral-800/80 px-4 py-2.5">
          <p className="text-[13px] leading-relaxed text-neutral-100">{message.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6">
      {/* thinking — collapsible, separate from the answer */}
      {message.thinking && <ThinkingBlock text={message.thinking} active={message.state === "streaming"} />}

      {/* assistant reply */}
      {message.text && (
        <div className="mb-2 max-w-[85%]">
          {message.state === "streaming" ? (
            <p className="text-[13px] leading-relaxed text-neutral-300">
              {message.text}
              <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-neutral-400 align-middle" />
            </p>
          ) : (
            <Markdown text={message.text} />
          )}
        </div>
      )}

      {/* tool calls */}
      {message.tools?.map((t) => <ToolCard key={t.id} tool={t} />)}

      {/* changed files summary */}
      {message.changedFiles && <ChangedFilesCard files={message.changedFiles} onOpen={onOpenDiff} />}
    </div>
  );
}