import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from './api/client';
import { Layout } from './components/Layout';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardPage } from './pages/DashboardPage';
import { LifecyclePage } from './pages/LifecyclePage';
import { MonitoringPage } from './pages/MonitoringPage';
import { PipelinePage } from './pages/PipelinePage';
import { SecurityPage } from './pages/SecurityPage';
import { SettingsPage } from './pages/SettingsPage';

function AppShell() {
  const [connectedRepo, setConnectedRepo] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [refreshSignal, setRefreshSignal] = useState<number>(0);

  const syncRepoHeader = useCallback(async () => {
    try {
      const res = await apiClient.getRepository();
      if (res.connected && res.repository) {
        setConnectedRepo(`${res.repository.owner}/${res.repository.name}`);
      } else {
        setConnectedRepo(null);
      }
      setLastUpdated(new Date().toISOString());
    } catch {
      // Backend might be offline in static mode; page banners handle explicit error display
    }
  }, []);

  useEffect(() => {
    syncRepoHeader();
  }, [syncRepoHeader, refreshSignal]);

  const triggerRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshSignal((s) => s + 1);
    setLastUpdated(new Date().toISOString());
    setTimeout(() => setRefreshing(false), 400);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(triggerRefresh, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, triggerRefresh]);

  return (
    <Layout
      connectedRepo={connectedRepo}
      lastUpdated={lastUpdated}
      autoRefresh={autoRefresh}
      onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
      onRefresh={triggerRefresh}
      refreshing={refreshing}
    >
      <Routes>
        <Route path="/" element={<DashboardPage refreshSignal={refreshSignal} />} />
        <Route path="/pipeline" element={<PipelinePage refreshSignal={refreshSignal} />} />
        <Route path="/lifecycle" element={<LifecyclePage />} />
        <Route path="/security" element={<SecurityPage refreshSignal={refreshSignal} />} />
        <Route path="/monitoring" element={<MonitoringPage refreshSignal={refreshSignal} />} />
        <Route path="/settings" element={<SettingsPage onRepositoryUpdated={triggerRefresh} />} />
      </Routes>
    </Layout>
  );
}

export function App({ useHashRouter = false }: { useHashRouter?: boolean }) {
  const RouterComponent = useHashRouter ? HashRouter : BrowserRouter;

  return (
    <ThemeProvider>
      <ToastProvider>
        <RouterComponent>
          <AppShell />
        </RouterComponent>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
