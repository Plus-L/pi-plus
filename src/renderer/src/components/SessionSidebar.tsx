import { useState } from "react";
import {
  IconPlus,
  IconStack2,
  IconSettings,
  IconFolderOpen,
  IconChevronRight,
} from "@tabler/icons-react";

export interface SessionInfo {
  path: string;
  name: string;
  cwd?: string;
  updatedAt: number;
  messageCount?: number;
}

interface Props {
  activeId: string;
  onSelect: (path: string) => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
  sessions: SessionInfo[];
}

function formatTime(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Group sessions by working directory (project). Cwd basename = project name. */
function groupByProject(sessions: SessionInfo[]): { name: string; cwd: string; sessions: SessionInfo[] }[] {
  const map = new Map<string, SessionInfo[]>();
  for (const s of sessions) {
    const cwd = s.cwd ?? "";
    const arr = map.get(cwd) ?? [];
    arr.push(s);
    map.set(cwd, arr);
  }
  return Array.from(map.entries()).map(([cwd, list]) => ({
    name: cwd ? cwd.split(/[\\/]/).pop() || cwd : "Sessions",
    cwd,
    sessions: list.sort((a, b) => b.updatedAt - a.updatedAt),
  }));
}

/**
 * Left rail grouped by project (pi's real model: sessions belong to a cwd).
 * Project = collapsible folder, sessions nested below. Settings pinned bottom.
 */
export function SessionSidebar({ activeId, onSelect, onNewSession, onOpenSettings, sessions }: Props): React.JSX.Element {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const projects = groupByProject(sessions);

  function toggleProject(cwd: string): void {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(cwd)) next.delete(cwd);
      else next.add(cwd);
      return next;
    });
  }

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-r border-ink-700 bg-ink-900">
      {/* Brand + new session */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-ink-100 font-medium text-[13px] leading-none text-ink-900">
            π
          </div>
          <span className="text-sm font-medium tracking-tight text-ink-100">pi Desk</span>
        </div>
        <button
          onClick={onNewSession}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-700 hover:text-ink-100"
          title="New session"
        >
          <IconPlus size={16} />
        </button>
      </div>

      {/* Projects (folders) with sessions nested */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        <div className="px-2 pb-1 text-[10px] font-medium tracking-widest text-ink-500 uppercase">
          {sessions.length === 0 ? "No sessions" : "Projects"}
        </div>
        {projects.map((project) => {
          const isCollapsed = collapsed.has(project.cwd);
          const hasActive = project.sessions.some((s) => s.path === activeId);
          return (
            <div key={project.cwd || "root"} className="mb-1">
              {/* Project folder header */}
              <button
                onClick={() => toggleProject(project.cwd)}
                className={`group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                  hasActive ? "bg-ink-700/50" : "hover:bg-ink-700/40"
                }`}
                title={project.cwd || undefined}
              >
                <IconChevronRight
                  size={12}
                  className={`shrink-0 text-ink-600 transition-transform ${isCollapsed ? "" : "rotate-90"}`}
                />
                <IconFolderOpen size={13} className="shrink-0 text-ink-500" />
                <span className={`truncate text-[12px] ${hasActive ? "text-ink-100" : "text-ink-300"}`}>
                  {project.name}
                </span>
                <span className="ml-auto shrink-0 font-mono text-[10px] text-ink-600">{project.sessions.length}</span>
              </button>

              {/* Sessions under this project */}
              {!isCollapsed && (
                <div className="ml-3 mt-0.5 border-l border-ink-700/80 pl-2">
                  {project.sessions.map((s) => (
                    <button
                      key={s.path}
                      onClick={() => onSelect(s.path)}
                      className={`group relative mb-0.5 flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors ${
                        s.path === activeId ? "bg-ink-700/70" : "hover:bg-ink-700/40"
                      }`}
                    >
                      {/* Active marker: the single accent moment in the rail */}
                      {s.path === activeId && (
                        <span className="absolute top-1/2 -left-[9px] h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent-400" />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className={`truncate text-[12px] ${s.path === activeId ? "text-ink-100" : "text-ink-200"}`}>
                          {s.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-ink-500">{formatTime(s.updatedAt)}</span>
                      </div>
                      {s.messageCount !== undefined && (
                        <div className="mt-0.5 flex items-center gap-1 text-[10px] text-ink-500">
                          <IconStack2 size={10} />
                          <span className="truncate font-mono">{s.messageCount} messages</span>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom: settings (t3code sidebar footer pattern) */}
      <div className="border-t border-ink-700 px-2 py-2">
        <button
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-ink-400 transition-colors hover:bg-ink-700 hover:text-ink-200"
        >
          <IconSettings size={13} />
          Settings
        </button>
      </div>
    </aside>
  );
}
