import React, { useEffect, useRef, useState } from "react";
import {
  Sun,
  Moon,
  Laptop,
  MessageSquare,
  ChevronRight,
  Menu,
  LogOut,
  ScrollText,
  Shield,
} from "lucide-react";
import { ScreenId } from "./Sidebar";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { RagLogo } from "../common/RagLogo";

interface HeaderProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  isBackendHealthy?: boolean;
  indexedCount?: number;
  onOpenMobileMenu?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  demoMode?: boolean;
  hostedLlmReady?: boolean;
  activeDemoProvider?: string | null;
}

const SCREEN_METADATA: Record<ScreenId, { title: string; group: string }> = {
  dashboard: { title: "Overview", group: "Workspace" },
  documents: { title: "Documents", group: "Workspace" },
  "pipeline-builder": { title: "Pipelines", group: "Workspace" },
  playground: { title: "Playground", group: "Workspace" },
  datasets: { title: "Datasets", group: "Evaluation" },
  evaluations: { title: "Evaluations", group: "Evaluation" },
  experiments: { title: "Experiments", group: "Evaluation" },
  "activity-logs": { title: "Activity Logs", group: "System" },
  settings: { title: "Settings", group: "System" },
};

export const Header: React.FC<HeaderProps> = ({
  activeScreen,
  onNavigate,
  onOpenMobileMenu,
  demoMode = false,
}) => {
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const meta = SCREEN_METADATA[activeScreen] || {
    title: "Overview",
    group: "Workspace",
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const initials = (user?.full_name || user?.email || "U")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-hairline bg-shell px-4 sm:px-5 flex items-center shrink-0">
      <div className="flex items-center justify-between gap-4 w-full">
        {/* Left: mobile trigger, brand mark, breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-raised transition-colors lg:hidden shrink-0"
            title="Open navigation"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 shrink-0 select-none rounded-lg pr-1 py-1 hover:opacity-90 transition-opacity"
            title="Overview"
          >
            <RagLogo size={26} />
            <span className="text-[15px] font-medium tracking-[-0.01em] text-ink leading-none">
              RAG Studio
            </span>
          </button>

          <span className="hidden sm:block h-4 w-px bg-hairline shrink-0" aria-hidden="true" />

          <nav
            aria-label="Breadcrumb"
            className="hidden sm:flex items-center gap-1.5 text-[13px] min-w-0"
          >
            <span className="text-ink-muted">{meta.group}</span>
            <ChevronRight className="w-3.5 h-3.5 text-ink-muted shrink-0" strokeWidth={1.5} />
            <span className="text-ink font-medium truncate">{meta.title}</span>
          </nav>

          {demoMode && (
            <span className="hidden md:inline-flex status-pill status-pill-accent ml-1">
              Demo
            </span>
          )}
        </div>

        {/* Right: theme switcher + contextual action + user menu */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-raised border border-hairline"
            role="group"
            aria-label="Theme"
          >
            {[
              { id: "light" as const, label: "Light", icon: Sun },
              { id: "dark" as const, label: "Dark", icon: Moon },
              { id: "system" as const, label: "System", icon: Laptop },
            ].map((option) => {
              const Icon = option.icon;
              const isSelected = theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTheme(option.id)}
                  title={`${option.label} theme`}
                  aria-label={`${option.label} theme`}
                  aria-pressed={isSelected}
                  className={`w-7 h-7 flex items-center justify-center rounded-[6px] transition-[background-color,color] duration-150 ease-out ${
                    isSelected
                      ? "bg-[var(--active-row-bg)] text-ink shadow-[var(--active-row-shadow)]"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>

          {activeScreen !== "playground" && (
            <button
              type="button"
              onClick={() => onNavigate("playground")}
              className="btn-secondary !h-8 !px-3"
              title="Open Playground"
            >
              <MessageSquare className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} />
              <span className="hidden sm:inline">Playground</span>
            </button>
          )}

          {user && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 h-8 pl-1 pr-2 rounded-lg border border-hairline bg-raised hover:bg-surface-hover transition-colors"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={user.email}
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.full_name}
                    className="w-6 h-6 rounded-md object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-md bg-accent-soft text-accent border border-accent-border text-[11px] font-semibold flex items-center justify-center">
                    {initials}
                  </span>
                )}
                <span className="hidden md:inline text-[13px] font-medium text-ink max-w-[120px] truncate">
                  {user.full_name || user.email}
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 popover-panel p-1.5 z-50 animate-fade-in"
                >
                  <div className="px-2.5 py-2 border-b border-hairline mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-ink truncate">
                        {user.full_name}
                      </span>
                      <span className="status-pill !py-0.5 !px-1.5 text-[10px] uppercase">
                        <Shield className="w-2.5 h-2.5" strokeWidth={1.5} />
                        {user.role}
                      </span>
                    </div>
                    <div className="text-[12px] text-ink-muted truncate mt-0.5">
                      {user.email}
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate("activity-logs");
                    }}
                    className="w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-[13px] text-ink-secondary hover:text-ink hover:bg-raised transition-colors"
                  >
                    <ScrollText className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Activity Logs</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-[13px] text-[var(--semantic-negative)] hover:bg-[var(--semantic-negative-soft)] transition-colors mt-0.5"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
