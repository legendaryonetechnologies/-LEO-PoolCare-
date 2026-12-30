import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Waves,
  AlertCircle,
  FlaskConical,
  Wrench,
  CalendarClock,
  IndianRupee,
  ArrowRight,
  Plus,
  Bot,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Cell,
} from 'recharts';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch, getDashboardMetrics } from '@/lib/calculations';
import { formatDate, formatDateTime, formatINR, formatINRCompact } from '@/lib/utils';
import { Button, Card, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export function DashboardPage() {
  const navigate = useNavigate();
  const store = usePoolCareStore();
  const { settings, branches } = store;
  const branchId = settings.activeBranchId;

  const metrics = useMemo(() => getDashboardMetrics(store, branchId), [store, branchId]);
  const visits = useMemo(() => filterByBranch(store.visits, branchId), [store.visits, branchId]);
  const readings = useMemo(
    () => filterByBranch(store.readings, branchId).filter((r) => !r.archived),
    [store.readings, branchId]
  );
  const workOrders = useMemo(
    () => filterByBranch(store.workOrders, branchId).filter((w) => !w.archived),
    [store.workOrders, branchId]
  );
  const invoices = useMemo(
    () =>
      filterByBranch(store.invoices, branchId).filter(
        (i) => !i.archived && i.status !== 'Void / Reversed'
      ),
    [store.invoices, branchId]
  );
  const auditLogs = useMemo(
    () => filterByBranch(store.auditLogs, branchId).slice(0, 7),
    [store.auditLogs, branchId]
  );

  const visitStatusData = useMemo(() => {
    const counts: Record<string, number> = {
      Completed: 0,
      Scheduled: 0,
      Assigned: 0,
      'In Progress': 0,
      Overdue: 0,
      Exception: 0,
    };
    for (const v of visits) {
      if (v.status in counts) counts[v.status] += 1;
    }
    const colors: Record<string, string> = {
      Completed: '#059669',
      Scheduled: '#0284c7',
      Assigned: '#0ea5e9',
      'In Progress': '#06b6d4',
      Overdue: '#e11d48',
      Exception: '#d97706',
    };
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: colors[name],
    }));
  }, [visits]);

  const phTrendData = useMemo(() => {
    return readings
      .filter((r) => r.parameterLabel.toLowerCase().includes('ph'))
      .slice()
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((r) => ({
        label: `${r.poolRef} · ${formatDate(r.recordedAt, 'dd MMM')}`,
        value: r.enteredValue,
        min: r.bandMin,
        max: r.bandMax,
      }));
  }, [readings]);

  const branchRevenueData = useMemo(() => {
    return branches.map((b) => {
      const bInv = store.invoices.filter(
        (i) => i.branchId === b.id && !i.archived && i.status !== 'Void / Reversed'
      );
      return {
        branch: b.city,
        billed: bInv.reduce((s, i) => s + i.totalAmount, 0),
        collected: bInv.reduce((s, i) => s + i.paidAmount, 0),
      };
    });
  }, [branches, store.invoices]);

  const kpiCards = [
    {
      label: 'Pools Serviced',
      value: `${metrics.poolsServiced} / ${metrics.poolsTotal}`,
      hint: 'Active / total non-archived profiles',
      icon: Waves,
      color: 'text-sky-700 bg-sky-100 dark:bg-sky-950 dark:text-sky-300',
      route: '/pools',
    },
    {
      label: 'Visits Overdue',
      value: String(metrics.visitsOverdue),
      hint: `${metrics.completedVisits}/${metrics.scheduledVisits} completed (${metrics.visitCompletionRate}%)`,
      icon: AlertCircle,
      color:
        metrics.visitsOverdue > 0
          ? 'text-rose-700 bg-rose-100 dark:bg-rose-950 dark:text-rose-300'
          : 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300',
      route: '/contracts',
    },
    {
      label: 'Reading Exceptions',
      value: String(metrics.readingExceptions),
      hint: `Of ${metrics.totalReadings} entered reading logs`,
      icon: FlaskConical,
      color:
        metrics.readingExceptions > 0
          ? 'text-amber-700 bg-amber-100 dark:bg-amber-950 dark:text-amber-300'
          : 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300',
      route: '/readings',
    },
    {
      label: 'Equipment Tickets',
      value: String(metrics.openTickets),
      hint: `${metrics.totalTickets} total logged tickets`,
      icon: Wrench,
      color: 'text-cyan-700 bg-cyan-100 dark:bg-cyan-950 dark:text-cyan-300',
      route: '/equipment',
    },
    {
      label: 'Contract Renewals',
      value: String(metrics.renewalsDue),
      hint: `Due within 30 days (${metrics.activeContracts} active)`,
      icon: CalendarClock,
      color: 'text-indigo-700 bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300',
      route: '/contracts',
    },
    {
      label: 'Revenue (Demo)',
      value: formatINRCompact(metrics.revenueBilled),
      hint: `${formatINRCompact(metrics.revenueCollected)} paid · ${formatINRCompact(metrics.outstandingTotal)} due`,
      icon: IndianRupee,
      color: 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300',
      route: '/billing',
    },
  ];

  const queueItems = [
    ...visits
      .filter((v) => v.status === 'Overdue' || v.status === 'Exception')
      .map((v) => ({
        id: v.id,
        ref: v.refCode,
        title: `${v.poolRef} · Visit ${v.status}`,
        subtitle: `${v.scheduledDate} (${v.timeSlot}) · ${v.assignedStaffName}`,
        status: v.status,
        route: '/contracts',
      })),
    ...readings
      .filter((r) => r.status === 'Exception Logged')
      .map((r) => ({
        id: r.id,
        ref: r.refCode,
        title: `${r.poolRef} · ${r.parameterLabel}: ${r.enteredValue} ${r.unit}`,
        subtitle: `Configured band ${r.bandMin}–${r.bandMax} ${r.unit}`,
        status: r.status,
        route: '/readings',
      })),
    ...workOrders
      .filter((w) => w.status === 'Open' || w.status === 'In Review')
      .map((w) => ({
        id: w.id,
        ref: w.refCode,
        title: `${w.equipmentIdLabel} · ${w.reportedIssue}`,
        subtitle: `${w.poolRef} · Tech: ${w.technicianName}`,
        status: w.status,
        route: '/equipment',
      })),
  ].slice(0, 7);

  const activeBranchName =
    branchId === 'ALL'
      ? 'All Branches (Combined View)'
      : branches.find((b) => b.id === branchId)?.name ?? branchId;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Dashboard"
        subtitle={`Scope: ${activeBranchName} · Real-time metrics derived from local browser storage`}
        badge={
          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
            Demo Session
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/assistant')}>
              <Bot className="h-3.5 w-3.5" />
              Ask Local Assistant
            </Button>
            <Button size="sm" onClick={() => navigate('/pools')}>
              <Plus className="h-3.5 w-3.5" />
              New Pool Profile
            </Button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => navigate(kpi.route)}
              className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left shadow-xs transition-all hover:border-sky-400 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {kpi.label}
                </span>
                <div className={`rounded-lg p-1.5 ${kpi.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {kpi.value}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span className="truncate">{kpi.hint}</span>
                <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 text-sky-600" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Visit Schedule Distribution
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Recorded visit statuses in current branch scope
              </p>
            </div>
            <button
              onClick={() => navigate('/contracts')}
              className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
            >
              Calendar
            </button>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={visitStatusData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #d6e6f0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {visitStatusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Manually Entered pH Index Logs
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Operator-recorded values only (no chemical or dosing advice)
              </p>
            </div>
            <button
              onClick={() => navigate('/readings')}
              className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
            >
              View Logs
            </button>
          </div>
          <div className="h-60 w-full">
            {phTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={phTrendData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aquaArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis domain={[6.4, 8.5]} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="Entered pH"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#aquaArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-secondary)]">
                No pH reading logs recorded in this branch yet.
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Queue, Branch Revenue, Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Actionable Operational Queue */}
        <Card className="p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Exceptions & Pending Review Queue
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Overdue visits, reading exceptions & open tickets
              </p>
            </div>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {queueItems.length} items
            </span>
          </div>
          {queueItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
              No pending exceptions or overdue visits in this branch.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {queueItems.map((item) => (
                <button
                  key={`${item.ref}-${item.id}`}
                  onClick={() => navigate(item.route)}
                  className="flex w-full items-start justify-between gap-3 py-2.5 text-left hover:bg-[var(--bg-subtle)]/50 px-2 -mx-2 rounded-lg cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                        {item.ref}
                      </span>
                      <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                      {item.subtitle}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Branch Billing Comparison */}
        <Card className="p-4 lg:col-span-4">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Branch Billing Overview (INR)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Billed vs collected across demo branches ({invoices.length} in scope)
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchRevenueData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="branch" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="billed" name="Billed" fill="#0369a1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill="#06b6d4" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Recent Audit Activity */}
        <Card className="p-4 lg:col-span-3">
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Recent Activity</h2>
          </div>
          <div className="space-y-3">
            {auditLogs.map((log) => (
              <div key={log.id} className="border-l-2 border-sky-300 pl-3 dark:border-sky-800">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                    {log.entityRef}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    {formatDateTime(log.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-primary)]">
                  {log.summary}
                </p>
                <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                  {log.actorName}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
