import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Waves,
  CalendarDays,
  FlaskConical,
  Wrench,
  Package,
  ReceiptIndianRupee,
  Bot,
  MessageSquareText,
  BarChart3,
  Settings,
  Search,
  Bell,
  Moon,
  Sun,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { ROLE_DEFINITIONS, canAccess, getRoleDefinition } from '@/lib/permissions';
import { filterByBranch, getDashboardMetrics } from '@/lib/calculations';
import type { DemoRoleId, ModuleKey } from '@/types/domain';
import { LogoMark } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';
import { ToastContainer } from '@/components/ui/ToastContainer';

interface NavItem {
  key: ModuleKey;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Core Operations' | 'Logs & Assets' | 'Insights & Tools';
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/', icon: LayoutDashboard, group: 'Core Operations' },
  { key: 'pools', label: 'Clients & Pools', path: '/pools', icon: Waves, group: 'Core Operations' },
  { key: 'contracts', label: 'Contracts & Calendar', path: '/contracts', icon: CalendarDays, group: 'Core Operations' },
  { key: 'readings', label: 'Water Readings', path: '/readings', icon: FlaskConical, group: 'Logs & Assets' },
  { key: 'equipment', label: 'Equipment & Tickets', path: '/equipment', icon: Wrench, group: 'Logs & Assets' },
  { key: 'supplies', label: 'Supplies & Visits', path: '/supplies', icon: Package, group: 'Logs & Assets' },
  { key: 'billing', label: 'Billing & Renewals', path: '/billing', icon: ReceiptIndianRupee, group: 'Core Operations' },
  { key: 'assistant', label: 'Local AI Assistant', path: '/assistant', icon: Bot, group: 'Insights & Tools' },
  { key: 'communications', label: 'Comms (Demo)', path: '/communications', icon: MessageSquareText, group: 'Insights & Tools' },
  { key: 'reports', label: 'Reports Centre', path: '/reports', icon: BarChart3, group: 'Insights & Tools' },
  { key: 'settings', label: 'Settings & Data', path: '/settings', icon: Settings, group: 'Insights & Tools' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const store = usePoolCareStore();
  const { settings, branches, setActiveBranch, setActiveRole, setTheme } = store;
  const activeRole = getRoleDefinition(settings.activeRoleId);
  const metrics = useMemo(
    () => getDashboardMetrics(store, settings.activeBranchId),
    [store, settings.activeBranchId]
  );

  const visibleNav = NAV_ITEMS.filter((item) => canAccess(settings.activeRoleId, item.key, 'view'));
  const groups: Array<NavItem['group']> = ['Core Operations', 'Logs & Assets', 'Insights & Tools'];

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ refCode: string; label: string; module: string; route: string }> = [];

    for (const p of filterByBranch(store.pools, settings.activeBranchId)) {
      if (`${p.refCode} ${p.poolIdLabel} ${p.customerName} ${p.site}`.toLowerCase().includes(q)) {
        results.push({ refCode: p.refCode, label: `${p.poolIdLabel} · ${p.customerName}`, module: 'Pool', route: '/pools' });
      }
    }
    for (const c of filterByBranch(store.contracts, settings.activeBranchId)) {
      if (`${c.refCode} ${c.poolRef} ${c.packageName}`.toLowerCase().includes(q)) {
        results.push({ refCode: c.refCode, label: `${c.packageName} (${c.poolRef})`, module: 'Contract', route: '/contracts' });
      }
    }
    for (const w of filterByBranch(store.workOrders, settings.activeBranchId)) {
      if (`${w.refCode} ${w.equipmentIdLabel} ${w.reportedIssue}`.toLowerCase().includes(q)) {
        results.push({ refCode: w.refCode, label: `${w.equipmentIdLabel} · ${w.reportedIssue}`, module: 'Ticket', route: '/equipment' });
      }
    }
    for (const inv of filterByBranch(store.invoices, settings.activeBranchId)) {
      if (`${inv.refCode} ${inv.customerName} ${inv.contractRef}`.toLowerCase().includes(q)) {
        results.push({ refCode: inv.refCode, label: `${inv.customerName} (${inv.status})`, module: 'Invoice', route: '/billing' });
      }
    }
    return results.slice(0, 8);
  }, [searchQuery, store.pools, store.contracts, store.workOrders, store.invoices, settings.activeBranchId]);

  const currentNav = NAV_ITEMS.find((i) => i.path === location.pathname);
  const alertsCount = metrics.visitsOverdue + metrics.readingExceptions + metrics.lowStockCount + metrics.renewalsDue;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] text-sky-100">
      <div className="flex h-16 items-center justify-between border-b border-[var(--sidebar-border)] px-3.5">
        <LogoMark size="md" showSubtext={!collapsed} />
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden rounded-lg p-1.5 text-sky-300/80 hover:bg-white/10 hover:text-white lg:inline-flex cursor-pointer"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-sky-300 hover:bg-white/10 lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {groups.map((grp) => {
          const items = visibleNav.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              {!collapsed && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-sky-300/60 uppercase">
                  {grp}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.key}
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      end={item.path === '/'}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                        )
                      }
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[var(--sidebar-border)] p-3">
        {!collapsed ? (
          <div className="rounded-lg bg-white/5 p-2.5 text-[11px] leading-relaxed text-sky-200/85">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-300" />
              Demo Mode Active
            </div>
            <p className="mt-1 text-[10px] text-sky-200/70">
              Frontend-only local data. No live telemetry, control, or external AI.
            </p>
            <div className="mt-1.5 text-[10px] text-cyan-300/80">
              Powered by Legendary One
            </div>
          </div>
        ) : (
          <div className="flex justify-center" title="Demo Mode — Powered by Legendary One">
            <ShieldCheck className="h-4 w-4 text-cyan-300" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 transition-all duration-200 lg:block',
          collapsed ? 'w-[70px]' : 'w-64'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden items-center gap-1.5 text-xs text-[var(--text-secondary)] sm:flex">
              <span className="font-semibold text-sky-700 dark:text-sky-400">LEO PoolCare</span>
              <span>/</span>
              <span className="font-medium text-[var(--text-primary)]">
                {currentNav?.label ?? 'Workspace'}
              </span>
            </div>

            {/* Global search */}
            <div className="relative ml-1 w-44 sm:w-64 md:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pools, contracts, invoices..."
                className="h-8.5 w-full rounded-lg border border-slate-300/80 bg-[var(--bg-subtle)]/60 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-slate-400 focus:border-sky-600 focus:bg-[var(--bg-surface)] focus:outline-none dark:border-slate-700"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-10 left-0 z-40 w-80 max-w-[90vw] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
                  {searchResults.map((r) => (
                    <button
                      key={`${r.module}-${r.refCode}`}
                      onClick={() => {
                        setSearchQuery('');
                        navigate(r.route);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                          {r.refCode}
                        </span>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">{r.label}</p>
                      </div>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {r.module}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Branch Selector */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-2 py-1 md:flex">
              <Building2 className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
              <select
                aria-label="Active branch filter"
                value={settings.activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Switcher */}
            <div
              className="hidden items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 xl:flex dark:border-sky-900 dark:bg-sky-950/50"
              title="Demo roles — not secure authentication"
            >
              <span className="text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                Demo Role:
              </span>
              <select
                aria-label="Demo role switcher"
                value={settings.activeRoleId}
                onChange={(e) => setActiveRole(e.target.value as DemoRoleId)}
                className="bg-transparent text-xs font-semibold text-sky-900 focus:outline-none dark:text-sky-100 cursor-pointer"
              >
                {ROLE_DEFINITIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Local alerts"
              >
                <Bell className="h-4 w-4" />
                {alertsCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                    {alertsCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute top-11 right-0 z-40 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Local Operational Alerts
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-sky-700 hover:underline cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/contracts');
                      }}
                      className="flex w-full items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Overdue visits</span>
                      <span className="font-bold text-rose-600">{metrics.visitsOverdue}</span>
                    </button>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/readings');
                      }}
                      className="flex w-full items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Reading exceptions</span>
                      <span className="font-bold text-amber-600">{metrics.readingExceptions}</span>
                    </button>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/supplies');
                      }}
                      className="flex w-full items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Low / expiring supplies</span>
                      <span className="font-bold text-orange-600">{metrics.lowStockCount}</span>
                    </button>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/billing');
                      }}
                      className="flex w-full items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Renewals due (30d)</span>
                      <span className="font-bold text-sky-700">{metrics.renewalsDue}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              onClick={() => setTheme(settings.theme === 'light' ? 'dark' : 'light')}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
              title={`Switch to ${settings.theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {settings.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Sub-banner for role context on small screens */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-sky-50/60 px-4 py-1.5 text-[11px] text-sky-900 dark:bg-sky-950/30 dark:text-sky-200 xl:hidden">
          <div className="flex items-center gap-2">
            <span className="font-semibold">Role: {activeRole.label}</span>
            <span className="text-sky-700/70 dark:text-sky-300/70">
              (Demo roles — not secure authentication)
            </span>
          </div>
          <select
            value={settings.activeRoleId}
            onChange={(e) => setActiveRole(e.target.value as DemoRoleId)}
            className="rounded border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-medium dark:border-sky-800 dark:bg-slate-900"
          >
            {ROLE_DEFINITIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
          {children}
        </main>

        <footer className="no-print border-t border-[var(--border-subtle)] px-6 py-3 text-center text-[11px] text-[var(--text-secondary)]">
          LEO PoolCare · {settings.tagline} · Demo roles — not secure authentication ·{' '}
          <span className="font-medium text-sky-700 dark:text-sky-400">Powered by Legendary One</span>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}
