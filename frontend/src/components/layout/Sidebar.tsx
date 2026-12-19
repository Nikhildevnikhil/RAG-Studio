import React from "react";
import {
  LayoutDashboard,
  Files,
  Cpu,
  MessageSquare,
  Database,
  Activity,
  GitCompare,
  Settings,
  ScrollText,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { RagLogo } from "../common/RagLogo";

export type ScreenId =
  | "dashboard"
  | "documents"
  | "pipeline-builder"
  | "playground"
  | "datasets"
  | "evaluations"
  | "experiments"
  | "activity-logs"
  | "settings";

interface SidebarProps {
  activeScreen: ScreenId;
  onSelectScreen: (screen: ScreenId) => void;
  indexedCount?: number;
  isBackendHealthy?: boolean;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: ScreenId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }>;
}> = [
  {
    label: "Workspace",
    items: [
      { id: "dashboard", label: "Overview", icon: LayoutDashboard },
      { id: "documents", label: "Documents", icon: Files },
      { id: "pipeline-builder", label: "Pipelines", icon: Cpu },
      { id: "playground", label: "Playground", icon: MessageSquare },
    ],
  },
  {
    label: "Evaluation",
    items: [
      { id: "datasets", label: "Datasets", icon: Database },
      { id: "evaluations", label: "Evaluations", icon: Activity },
      { id: "experiments", label: "Experiments", icon: GitCompare },
    ],
  },
  {
    label: "System",
    items: [
      { id: "activity-logs", label: "Activity Logs", icon: ScrollText },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onSelectScreen,
  indexedCount = 0,
  isBackendHealthy = true,
  isOpenMobile = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const renderContent = (isMobile = false) => {
    const collapsed = !isMobile && isCollapsed;

    return (
      <div
        className={`flex-1 flex flex-col justify-between h-full ${
          collapsed ? "overflow-visible" : "overflow-y-auto overflow-x-hidden"
        }`}
      >
        <div className="flex-1 flex flex-col">
          {isMobile && (
            <div className="h-14 border-b border-hairline flex items-center justify-between px-4 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSelectScreen("dashboard");
                  onCloseMobile?.();
                }}
                className="flex items-center gap-2.5 min-w-0"
              >
                <RagLogo size={26} />
                <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">
                  RAG Studio
                </span>
              </button>

              <button
                type="button"
                onClick={onCloseMobile}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}

          <nav
            aria-label="Primary"
            className={`flex-1 ${collapsed ? "px-2 py-4" : "px-3 py-4"}`}
          >
            {NAV_GROUPS.map((group, gIdx) => (
              <div key={group.label} className={gIdx > 0 ? "mt-6" : ""}>
                {collapsed ? (
                  gIdx > 0 ? (
                    <div className="mb-3 mx-auto w-6 border-t border-hairline" />
                  ) : null
                ) : (
                  <div className="px-2.5 mb-2 text-[12px] font-normal text-ink-muted">
                    {group.label}
                  </div>
                )}

                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeScreen === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectScreen(item.id);
                          if (isMobile) {
                            onCloseMobile?.();
                          }
                        }}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative group flex items-center rounded-lg text-[14px] transition-[background-color,color,border-color] duration-150 ease-out ${
                          collapsed
                            ? "w-10 h-9 mx-auto justify-center"
                            : "w-full h-9 gap-2.5 px-2.5"
                        } ${
                          isActive
                            ? "bg-[var(--active-row-bg)] text-ink font-medium border border-hairline shadow-[var(--active-row-shadow)]"
                            : "text-ink-secondary hover:text-ink hover:bg-raised/70 border border-transparent font-normal"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
                            isActive
                              ? "text-accent"
                              : "text-ink-muted group-hover:text-ink-secondary"
                          }`}
                          strokeWidth={1.5}
                        />
                        {!collapsed && <span className="truncate leading-none">{item.label}</span>}
                        {!collapsed && item.id === "documents" && indexedCount > 0 && (
                          <span className="ml-auto font-mono text-[11px] tabular-nums text-ink-muted">
                            {indexedCount.toLocaleString()}
                          </span>
                        )}

                        {collapsed && (
                          <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 z-50">
                            <div className="px-2.5 py-1.5 rounded-lg popover-panel text-[12px] font-medium text-ink whitespace-nowrap">
                              {item.label}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer: backend index health + collapse control */}
        <div className="border-t border-hairline p-3 shrink-0 space-y-2">
          {!collapsed && (
            <div className="px-2.5 h-8 flex items-center justify-between text-[12px] text-ink-muted">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isBackendHealthy ? "bg-positive" : "bg-negative"
                  }`}
                />
                <span className="truncate">{isBackendHealthy ? "Index ready" : "API offline"}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {indexedCount.toLocaleString()}
              </span>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`group relative flex items-center rounded-lg text-[13px] text-ink-muted hover:text-ink hover:bg-raised/70 transition-[background-color,color] duration-150 ${
                collapsed ? "w-10 h-9 mx-auto justify-center" : "w-full h-9 px-2.5 justify-between"
              }`}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <span className="flex items-center gap-2.5">
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                ) : (
                  <PanelLeftClose className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                )}
                {!collapsed && <span>Collapse</span>}
              </span>
              {!collapsed && <kbd className="keycap">⌘B</kbd>}

              {collapsed && (
                <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 z-50">
                  <div className="px-2.5 py-1.5 rounded-lg popover-panel text-[12px] font-medium text-ink whitespace-nowrap flex items-center gap-2">
                    <span>Expand sidebar</span>
                    <kbd className="keycap">⌘B</kbd>
                  </div>
                </div>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:flex flex-col h-full select-none z-20 shrink-0 bg-shell border-r border-hairline transition-[width] duration-200 ease-out ${
          isCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className={`flex flex-col h-full ${isCollapsed ? "w-16 overflow-visible" : "w-60"}`}>
          {renderContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40 lg:hidden transition-opacity duration-200 ${
          isOpenMobile ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-shell border-r border-hairline flex flex-col h-full select-none transition-transform duration-200 ease-out lg:hidden ${
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {renderContent(true)}
      </aside>
    </>
  );
};
