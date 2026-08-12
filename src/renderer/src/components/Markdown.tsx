import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeHighlight from "rehype-highlight";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import type { Components } from "react-markdown";

/** Copy a code block to the clipboard, showing a transient check. */
function CopyButton({ text }: { text: string }): React.JSX.Element {
	const [copied, setCopied] = useState(false);
	return (
		<button
			onClick={() => {
				void navigator.clipboard.writeText(text);
				setCopied(true);
				setTimeout(() => setCopied(false), 1500);
			}}
			className="flex h-6 w-6 items-center justify-center rounded text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
			title="Copy code"
		>
			{copied ? (
				<IconCheck size={12} className="text-accent-400" />
			) : (
				<IconCopy size={12} />
			)}
		</button>
	);
}

/**
 * Enhanced assistant markdown (hermes + t3code reference):
 * react-markdown + remark-gfm (tables/strikethrough/autolinks) + remark-breaks
 * + rehype-highlight (syntax highlighting). Code blocks get a language label
 * and a copy button. Styled to the ink palette / emerald accent.
 */
export function Markdown({ text }: { text: string }): React.JSX.Element {
	const components = useMemo<Components>(
		() => ({
			// Fenced code blocks -> highlighted pre with header (lang + copy)
			pre: ({ children }) => (
				<CodeBlock children={children as React.ReactNode} />
			),
			// Inline code
			code: ({ className, children }) => {
				const isBlock = /language-/.test(className ?? "");
				if (isBlock) return <code className={className}>{children}</code>;
				return (
					<code className="rounded border border-ink-700/60 bg-ink-800/60 px-1.5 py-px font-mono text-[12px] text-accent-300">
						{children}
					</code>
				);
			},
			a: ({ href, children }) => {
				const h = href?.trim() ?? "";
				// Security: only http(s)/mailto links clickable; else plain text.
				if (!/^(https?:|mailto:)/i.test(h)) {
					return <span>{children}</span>;
				}
				return (
					<a
						href={h}
						target="_blank"
						rel="noreferrer"
						className="text-accent-300 underline underline-offset-2 decoration-accent-500/40 transition-colors hover:decoration-accent-400"
					>
						{children}
					</a>
				);
			},
			h1: (p) => (
				<h1
					className="mb-1 mt-4 text-[15px] font-semibold text-ink-100"
					{...p}
				/>
			),
			h2: (p) => (
				<h2
					className="mb-1 mt-3.5 text-[14px] font-semibold text-ink-100"
					{...p}
				/>
			),
			h3: (p) => (
				<h3
					className="mb-1 mt-3 text-[13.5px] font-semibold text-ink-100"
					{...p}
				/>
			),
			h4: (p) => (
				<h4
					className="mb-1 mt-2.5 text-[13px] font-medium text-ink-100"
					{...p}
				/>
			),
			p: ({ children }) => <p className="my-1.5 first:mt-0">{children}</p>,
			ul: ({ children }) => (
				<ul className="my-1.5 list-disc space-y-0.5 pl-5">{children}</ul>
			),
			ol: ({ children }) => (
				<ol className="my-1.5 list-decimal space-y-0.5 pl-5">{children}</ol>
			),
			li: ({ children }) => <li>{children}</li>,
			blockquote: ({ children }) => (
				<blockquote className="my-2 border-l-2 border-accent-500/40 pl-3 text-ink-400">
					{children}
				</blockquote>
			),
			hr: () => <hr className="my-3 border-ink-700" />,
			strong: ({ children }) => (
				<strong className="font-semibold text-ink-100">{children}</strong>
			),
			em: ({ children }) => <em>{children}</em>,
			del: ({ children }) => <del className="text-ink-500">{children}</del>,
			// GFM tables
			table: ({ children }) => (
				<div className="my-2 overflow-x-auto rounded-lg border border-ink-700/60">
					<table className="w-full border-collapse text-[12px]">
						{children}
					</table>
				</div>
			),
			thead: ({ children }) => (
				<thead className="bg-ink-800/60 text-left text-ink-300">
					{children}
				</thead>
			),
			th: ({ children }) => (
				<th className="border-b border-ink-700 px-3 py-1.5 font-medium">
					{children}
				</th>
			),
			td: ({ children }) => (
				<td className="border-b border-ink-700/60 px-3 py-1.5 text-ink-400">
					{children}
				</td>
			),
		}),
		[],
	);

	return (
		<div className="text-[13px] leading-[1.7] text-ink-300">
			<ReactMarkdown
				remarkPlugins={[remarkGfm, remarkBreaks]}
				rehypePlugins={[rehypeHighlight]}
				components={components}
			>
				{text}
			</ReactMarkdown>
		</div>
	);
}

/** A highlighted `<pre>` with a header row: language tag + copy button. */
function CodeBlock({
	children,
}: {
	children: React.ReactNode;
}): React.JSX.Element {
	// Extract the code element rehype-highlight produced.
	const codeEl = Array.isArray(children)
		? children.find(
				(c) =>
					c &&
					typeof c === "object" &&
					(c as { type?: string }).type === "code",
			)
		: children;
	const lang = extractLang(codeEl);
	const raw = extractText(codeEl);

	return (
		<div className="my-2 overflow-hidden rounded-lg border border-ink-700/60 bg-ink-950/70">
			<div className="flex items-center justify-between border-b border-ink-700/60 bg-ink-900/80 px-3 py-1.5">
				<span className="font-mono text-[10px] tracking-wide text-ink-500 uppercase">
					{lang || "code"}
				</span>
				<CopyButton text={raw} />
			</div>
			<pre
				className="overflow-x-auto p-3.5 font-mono leading-relaxed"
				style={{ fontSize: "var(--font-size-code)" }}
			>
				{children}
			</pre>
		</div>
	);
}

/** Extract language from a highlighted <code class="language-x hljs">. */
function extractLang(node: unknown): string {
	if (!node || typeof node !== "object") return "";
	const props = (node as { props?: { className?: unknown } }).props;
	const cls = Array.isArray(props?.className)
		? props!.className.find((c) => c.startsWith("language-"))
		: "";
	return typeof cls === "string" ? cls.slice("language-".length) : "";
}

/** Collapse a highlighted code node tree to plain text. */
function extractText(node: unknown): string {
	if (node == null) return "";
	if (typeof node === "string" || typeof node === "number") return String(node);
	if (Array.isArray(node)) return node.map(extractText).join("");
	const obj = node as { props?: { children?: unknown } };
	if (obj.props && obj.props.children !== undefined)
		return extractText(obj.props.children);
	return "";
}
