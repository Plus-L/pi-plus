import { useState } from "react";
import {
  IconPlus,
  IconSparkles,
  IconStack2,
  IconSettings,
  IconFolderOpen,
  IconChevronRight,
} from "@tabler/icons-react";
import { MOCK_PROJECTS, type MockSession } from "../mock";

interface Props {
  activeId: string;
  onSelect: (s: MockSession) => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
}

/**
 * Left rail grouped by project (pi's real model: sessions belong to a cwd).
 * Project = collapsible folder, sessions nested below. Settings pinned bottom.
 */
export function SessionSidebar({ activeId, onSelect, onNewSession, onOpenSettings }: Props): React.JSX.Element {
  // Which projects are expanded (default: all)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  function toggleProject(id: string): void {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-neutral-800 bg-[#0f1115]">
      {/* Brand + new session */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-neutral-100 text-neutral-900">
            <IconSparkles size={14} strokeWidth={2} />
          </div>
          <span className="text-sm font-medium tracking-tight text-neutral-100">pi Desk</span>
        </div>
        <button
          onClick={onNewSession}
          className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
          title="New session"
        >
          <IconPlus size={16} />
        </button>
      </div>

      {/* Projects (folders) with sessions nested */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        <div className="px-2 pb-1 text-[10px] font-medium tracking-widest text-neutral-500 uppercase">
          Projects
        </div>
        {MOCK_PROJECTS.map((project) => {
          const isCollapsed = collapsed.has(project.id);
          const hasActive = project.sessions.some((s) => s.id === activeId);
          return (
            <div key={project.id} className="mb-1">
              {/* Project folder header */}
              <button
                onClick={() => toggleProject(project.id)}
                className={`group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                  hasActive ? "bg-neutral-800/50" : "hover:bg-neutral-800/40"
                }`}
                title={project.cwd}
              >
                <IconChevronRight
                  size={12}
                  className={`shrink-0 text-neutral-600 transition-transform ${isCollapsed ? "" : "rotate-90"}`}
                />
                <IconFolderOpen size={13} className={`shrink-0 ${hasActive ? "text-emerald-400" : "text-neutral-500"}`} />
                <span className={`truncate text-[12px] ${hasActive ? "text-neutral-100" : "text-neutral-300"}`}>
                  {project.name}
                </span>
                <span className="ml-auto shrink-0 text-[10px] text-neutral-600">{project.sessions.length}</span>
              </button>

              {/* Sessions under this project */}
              {!isCollapsed && (
                <div className="ml-3 mt-0.5 border-l border-neutral-800/80 pl-2">
                  {project.sessions.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onSelect(s)}
                      className={`group mb-0.5 flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors ${
                        s.id === activeId ? "bg-neutral-800/80" : "hover:bg-neutral-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] text-neutral-200">{s.title}</span>
                        <span className="shrink-0 text-[10px] text-neutral-500">{s.time}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] text-neutral-500">
                        <IconStack2 size={10} />
                        <span className="truncate">{s.messages.length} messages · {s.model}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom: settings (t3code sidebar footer pattern) */}
      <div className="border-t border-neutral-800 px-2 py-2">
        <button
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
        >
          <IconSettings size={13} />
          Settings
        </button>
      </div>
    </aside>
  );
}