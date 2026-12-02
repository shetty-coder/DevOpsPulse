import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  GitBranch,
  Infinity as InfinityIcon,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Workflow,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/pipeline', label: 'Pipeline', icon: Workflow },
  { to: '/lifecycle', label: 'DevOps Lifecycle', icon: InfinityIcon },
  { to: '/security', label: 'Security', icon: ShieldCheck },
  { to: '/monitoring', label: 'Monitoring', icon: Activity },
  { to: '/settings', label: 'GitHub & Settings', icon: Settings },
];

export function Layout({
  children,
  connectedRepo,
  lastUpdated,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
  refreshing,
}: {
  children: React.ReactNode;
  connectedRepo: string | null;
  lastUpdated: string | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800/80">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              DevOpsPulse
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              CI/CD Intelligence
            </div>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-500/10 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 dark:border-slate-800/80">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <GitBranch className="h-3.5 w-3.5" />
            <span>Target Repository</span>
          </div>
          <div className="mt-1 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-200">
            {connectedRepo || 'Not connected'}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-grid-surface flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0F172A]/90 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0F172A]/80 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  connectedRepo ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {connectedRepo ? `Connected: ${connectedRepo}` : 'No GitHub repo connected'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {lastUpdated && (
              <span className="hidden font-mono text-xs text-slate-500 dark:text-slate-400 md:inline">
                Updated {new Date(lastUpdated).toLocaleTimeString()}
              </span>
            )}

            <button
              type="button"
              onClick={onToggleAutoRefresh}
              aria-pressed={autoRefresh}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                autoRefresh
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  autoRefresh ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              Live: {autoRefresh ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh telemetry"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
