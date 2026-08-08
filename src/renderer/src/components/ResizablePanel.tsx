import { useRef, useState, type ReactNode } from "react";
import { IconLayoutSidebarLeftExpand } from "@tabler/icons-react";

interface Props {
  /** Side the resize handle sits on: 'left' means panel is on the left of content. */
  side: "left" | "right";
  collapsed: boolean;
  /** Toggle collapse/expand (called by rail click or drag-to-collapse). */
  onToggle: () => void;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  /** Label shown vertically on the collapsed rail. */
  railLabel: string;
  children: ReactNode;
}

/**
 * Collapsible + drag-resizable panel — t3code SidebarRail pattern.
 * Expanded: content + a 4px drag rail (pointer events, rAF-throttled).
 * Collapsed: a slim vertical rail that expands on click.
 * The panel owns its width state, so drag updates width live and content
 * follows immediately (no parent animation fighting the style width).
 */
export function ResizablePanel({
  side,
  collapsed,
  onToggle,
  defaultWidth,
  minWidth,
  maxWidth,
  railLabel,
  children,
}: Props): React.JSX.Element {
  const [width, setWidth] = useState(defaultWidth);
  const dragRef = useRef<{ startX: number; startWidth: number; next?: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  function onPointerDown(e: React.PointerEvent): void {
    if (collapsed) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startWidth: width };
  }

  function onPointerMove(e: React.PointerEvent): void {
    if (!dragRef.current) return;
    const delta = side === "left" ? e.clientX - dragRef.current.startX : dragRef.current.startX - e.clientX;
    const next = Math.max(minWidth, Math.min(maxWidth, dragRef.current.startWidth + delta));
    // rAF-throttled: always store the latest target, apply once per frame.
    dragRef.current.next = next;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (dragRef.current) setWidth(dragRef.current.next ?? width);
    });
  }

  function onPointerUp(e: React.PointerEvent): void {
    if (!dragRef.current) return;
    const delta = side === "left" ? e.clientX - dragRef.current.startX : dragRef.current.startX - e.clientX;
    const total = dragRef.current.startWidth + delta;
    dragRef.current = null;
    if (total < minWidth * 0.5) {
      onToggle();
      return;
    }
    setWidth(Math.max(minWidth, Math.min(maxWidth, total)));
  }

  // Collapsed: slim rail, click to expand. No button inside — the rail itself
  // is the affordance (t3code SidebarRail), avoiding duplicate expand buttons.
  if (collapsed) {
    return (
      <button
        onClick={onToggle}
        title="Expand sidebar"
        className={`flex w-9 shrink-0 flex-col items-center gap-2 border-ink-700 bg-ink-900 py-2 transition-colors hover:bg-ink-800 ${
          side === "left" ? "border-r" : "border-l"
        }`}
      >
        <IconLayoutSidebarLeftExpand size={14} className="text-ink-500" />
        <div className="h-px w-4 bg-ink-700" />
        <span className="text-[9px] tracking-widest text-ink-600 uppercase" style={{ writingMode: "vertical-rl" }}>
          {railLabel}
        </span>
      </button>
    );
  }

  return (
    <div className="relative flex h-full shrink-0" style={{ width }}>
      <div className="h-full w-full overflow-hidden">{children}</div>
      {/* Rail: drag to resize */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        title="Drag to resize"
        className={`absolute inset-y-0 z-20 w-1.5 cursor-col-resize transition-colors hover:bg-accent-500/30 active:bg-accent-500/50 ${
          side === "left" ? "-right-0.75" : "-left-0.75"
        }`}
      />
    </div>
  );
}