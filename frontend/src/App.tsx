import { useState, useEffect } from "react";
import { Sidebar, ScreenId } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { DashboardScreen } from "./screens/DashboardScreen";
import { DocumentsScreen } from "./screens/DocumentsScreen";
import { PipelineBuilderScreen } from "./screens/PipelineBuilderScreen";
import { PlaygroundScreen } from "./screens/PlaygroundScreen";
import { DatasetStudioScreen } from "./screens/DatasetStudioScreen";
import { EvaluationsScreen } from "./screens/EvaluationsScreen";
import { ExperimentsScreen } from "./screens/ExperimentsScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { ThemeProvider } from "./context/ThemeContext";
import { api } from "./services/api";

function AppContent() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>("dashboard");
  const [indexedCount, setIndexedCount] = useState<number>(0);
  const [isBackendHealthy, setIsBackendHealthy] = useState<boolean>(true);
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [hostedLlmReady, setHostedLlmReady] = useState<boolean>(false);
  const [activeDemoProvider, setActiveDemoProvider] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("rag_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("rag_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleToggleSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 8000);
    return () => clearInterval(interval);
  }, []);

  const checkHealth = async () => {
    try {
      const res = await api.getDashboard();
      setIndexedCount(res?.metrics?.total_indexed_chunks || 0);
      setDemoMode(Boolean(res?.demo_mode));
      setHostedLlmReady(Boolean(res?.hosted_llm_ready));
      setActiveDemoProvider(res?.active_demo_provider || null);
      setIsBackendHealthy(true);
    } catch {
      setIsBackendHealthy(false);
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden bg-canvas text-ink font-sans selection:bg-accent-soft selection:text-accent">
      <Header
        activeScreen={activeScreen}
        onNavigate={setActiveScreen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        isSidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
        demoMode={demoMode}
        hostedLlmReady={hostedLlmReady}
        activeDemoProvider={activeDemoProvider}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          indexedCount={indexedCount}
          isBackendHealthy={isBackendHealthy}
          isOpenMobile={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
        />

        <main className="flex-1 overflow-y-auto min-w-0 bg-canvas">
          {activeScreen === "dashboard" && <DashboardScreen onNavigate={setActiveScreen} />}
          {activeScreen === "documents" && <DocumentsScreen />}
          {activeScreen === "pipeline-builder" && <PipelineBuilderScreen />}
          {activeScreen === "playground" && <PlaygroundScreen />}
          {activeScreen === "datasets" && <DatasetStudioScreen />}
          {activeScreen === "evaluations" && <EvaluationsScreen />}
          {activeScreen === "experiments" && <ExperimentsScreen />}
          {activeScreen === "settings" && <SettingsScreen />}
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
