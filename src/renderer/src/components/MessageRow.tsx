import { motion, useReducedMotion } from "motion/react";
import { ThinkingBlock } from "./ThinkingBlock";
import { ToolCard } from "./ToolCard";
import { ChangedFilesCard } from "./ChangedFilesCard";
import type { RenderGroup } from "../transcript";

interface Props {
  group: Extract<RenderGroup, { kind: "message" }>;
  onOpenDiff: (path: string) => void;
}

/** Render inline `code` and **bold** segments (prototype-grade markdown). */
function Inline({ line }: { line: string }): React.JSX.Element {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) {
          return (
            <strong key={i} className="font-medium text-ink-100">
              {p.slice(2, -2)}
            </strong>
          );
        }
        if (p.startsWith("`") && p.endsWith("`")) {
          return (
            <code key={i} className="rounded border border-ink-700/60 bg-ink-800/60 px-1 py-px font-mono text-[12px] text-accent-300">
              {p.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function Markdown({ text }: { text: string }): React.JSX.Element {
  // Prototype: minimal inline markdown (bold, code, lists). Full markdown
  // renderer + shiki highlighting lands in a later iteration.
  const lines = text.split("\n");
  return (
    <div className="text-[13px] leading-[1.7] text-ink-300">
      {lines.map((line, i) => {
        if (/^[-•] /.test(line)) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-ink-600">•</span>
              <span>
                <Inline line={line.replace(/^[-•] /, "")} />
              </span>
            </div>
          );
        }
        if (/^\d+\. /.test(line)) {
          const num = line.match(/^(\d+)\. /)![1];
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="font-mono text-[12px] text-ink-500">{num}.</span>
              <span>
                <Inline line={line.replace(/^\d+\. /, "")} />
              </span>
            </div>
          );
        }
        return (
          <p key={i} className={line === "" ? "h-2" : ""}>
            <Inline line={line} />
          </p>
        );
      })}
    </div>
  );
}

/**
 * Aggregate changed files from this group's edit/write tools. No add/del
 * stats in the real data — degrade to a plain path list.
 */
function changedFilesOf(group: Extract<RenderGroup, { kind: "message" }>): { path: string }[] {
  const seen = new Set<string>();
  const files: { path: string }[] = [];
  for (const t of group.tools) {
    if (t.toolName !== "edit" && t.toolName !== "write") continue;
    const path = argsPath(t.args);
    if (path && !seen.has(path)) {
      seen.add(path);
      files.push({ path });
    }
  }
  return files;
}

function argsPath(args: unknown): string | null {
  if (!args || typeof args !== "object") return null;
  const a = args as Record<string, unknown>;
  const path = a.path ?? a.file ?? a.filename ?? a.source;
  return typeof path === "string" ? path : null;
}

export function MessageRow({ group, onOpenDiff }: Props): React.JSX.Element {
  const { message, tools } = group;
  const reduceMotion = useReducedMotion();
  const enter = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
      };

  if (message.role === "user") {
    return (
      <motion.div className="mb-6 flex justify-end" {...enter}>
        <div className="max-w-[85%] rounded-xl bg-ink-700/80 px-4 py-2.5">
          <p className="text-[13px] leading-relaxed text-ink-100">{message.text}</p>
        </div>
      </motion.div>
    );
  }

  const changedFiles = changedFilesOf(group);

  return (
    <motion.div className="mb-6" {...enter}>
      {/* thinking — collapsible, separate from the answer */}
      {message.thinking.trim() !== "" && (
        <ThinkingBlock text={message.thinking} active={message.streaming} />
      )}

      {/* assistant reply */}
      {message.text && (
        <div className="mb-2 max-w-[85%]">
          {message.streaming ? (
            <p className="text-[13px] leading-[1.7] text-ink-300">
              {message.text}
              <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-accent-400 align-middle" />
            </p>
          ) : (
            <Markdown text={message.text} />
          )}
        </div>
      )}

      {/* tool calls */}
      {tools.map((t, i) => (
        <ToolCard key={t.toolCallId ?? `${t.toolName}-${i}`} tool={t} onOpenDiff={onOpenDiff} />
      ))}

      {/* changed files summary */}
      {changedFiles.length > 0 && <ChangedFilesCard files={changedFiles} onOpen={onOpenDiff} />}
    </motion.div>
  );
}
