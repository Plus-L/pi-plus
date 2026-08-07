import { useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";

interface Props {
  /** Side the resize handle sits on: 'left' means panel is on the left of content. */
  side: "left" | "right";
  collapsed: boolean;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  onCollapse: () => void;
  children: ReactNode;
}

/**
 * Collapsible + drag-resizable panel — t3code SidebarRail pattern:
 * a 4px rail between panel and content; pointerdown starts a rAF-throttled
 * resize, dragging past a threshold collapses. Collapse/expand animates.
 */
export function ResizablePanel({
  side,
  collapsed,
  defaultWidth,
  minWidth,
  maxWidth,
  onCollapse,
  children,
}: Props): React.JSX.Element {
  const [width, setWidth] = useState(defaultWidth);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  function onPointerDown(e: React.PointerEvent): void {
    if (collapsed) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startWidth: width };
    setDragging(true);
  }

  function onPointerMove(e: React.PointerEvent): void {
    if (!dragRef.current) return;
    const delta = side === "left" ? e.clientX - dragRef.current.startX : dragRef.current.startX - e.clientX;
    const next = Math.max(minWidth, Math.min(maxWidth, dragRef.current.startWidth + delta));
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setWidth(next);
    });
  }

  function onPointerUp(e: React.PointerEvent): void {
    if (!dragRef.current) return;
    const delta = side === "left" ? e.clientX - dragRef.current.startX : dragRef.current.startX - e.clientX;
    const total = dragRef.current.startWidth + delta;
    dragRef.current = null;
    setDragging(false);
    if (total < minWidth * 0.5) {
      onCollapse();
      return;
    }
    setWidth(Math.max(minWidth, Math.min(maxWidth, total)));
  }

  if (collapsed) return <></>;

  return (
    <div className="relative flex h-full shrink-0" style={{ width }}>
      <div className="h-full w-full overflow-hidden">{children}</div>
      {/* Rail: drag to resize (t3code SidebarRail) */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        title="Drag to resize"
        className={`absolute inset-y-0 z-20 w-1.5 cursor-col-resize transition-colors ${
          dragging ? "bg-accent-500/50" : "hover:bg-accent-500/30"
        } ${side === "left" ? "-right-0.75" : "-left-0.75"}`}
      />
    </div>
  );
}