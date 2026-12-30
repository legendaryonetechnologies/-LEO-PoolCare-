import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch, getDashboardMetrics } from '@/lib/calculations';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/export';
import { formatDate, formatINR } from '@/lib/utils';
import { Button, Card, PageHeader, StatusBadge } from '@/components/ui/Primitives';

type ReportKey = 'operations' | 'readings' | 'equipment' | 'billing';

export function ReportsPage() {
  const store = usePoolCareStore();
  const { settings } = store;
  const [report, setReport] = useState<ReportKey>('operations');

  const metrics = useMemo(
    () => getDashboardMetrics(store, settings.activeBranchId),
    [store, settings.activeBranchId]
  );

  const scopedVisits = useMemo(
    () => filterByBranch(store.visits, settings.activeBranchId),
    [store.visits, settings.activeBranchId]
  );
  const scopedReadings = useMemo(
    () => filterByBranch(store.readings, settings.activeBranchId).filter((r) => !r.archived),
    [store.readings, settings.activeBranchId]
  );
  const scopedWorkOrders = useMemo(
    () => filterByBranch(store.workOrders, settings.activeBranchId).filter((w) => !w.archived),
    [store.workOrders, settings.activeBranchId]
  );
  const scopedInvoices = useMemo(
    () => filterByBranch(store.invoices, settings.activeBranchId).filter((i) => !i.archived),
    [store.invoices, settings.activeBranchId]
  );

  const exportData = useMemo<Record<string, unknown>[]>(() => {
    if (report === 'operations') {
      return scopedVisits.map((v) => ({
        VisitRef: v.refCode,
        Pool: v.poolRef,
        Contract: v.contractRef,
        Date: v.scheduledDate,
        Slot: v.timeSlot,
        Technician: v.assignedStaffName,
        Checklist: v.checklistResult,
        Status: v.status,
      }));
    }
    if (report === 'readings') {
      return scopedReadings.map((r) => ({
        ReadingRef: r.refCode,
        Pool: r.poolRef,
        Parameter: r.parameterLabel,
        Value: r.enteredValue,
        Unit: r.unit,
        Band: `${r.bandMin}-${r.bandMax}`,
        Status: r.status,
        Reviewer: r.reviewerName ?? '',
      }));
    }
    if (report === 'equipment') {
      return scopedWorkOrders.map((w) => ({
        TicketRef: w.refCode,
        Pool: w.poolRef,
        Equipment: w.equipmentIdLabel,
        Issue: w.reportedIssue,
        Priority: w.priority,
        Technician: w.technicianName,
        Status: w.status,
      }));
    }
    return scopedInvoices.map((i) => ({
      InvoiceRef: i.refCode,
      Contract: i.contractRef,
      Customer: i.customerName,
      Period: i.periodLabel,
      TotalINR: i.totalAmount,
      PaidINR: i.paidAmount,
      OutstandingINR: i.outstandingAmount,
      Status: i.status,
    }));
  }, [report, scopedVisits, scopedReadings, scopedWorkOrders, scopedInvoices]);

  const chartSeries = useMemo(() => {
    const counts = new Map<string, number>();
    const list =
      report === 'operations'
        ? scopedVisits.map((v) => v.status)
        : report === 'readings'
          ? scopedReadings.map((r) => r.status)
          : report === 'equipment'
            ? scopedWorkOrders.map((w) => w.status)
            : scopedInvoices.map((i) => i.status);
    for (const s of list) counts.set(s, (counts.get(s) ?? 0) + 1);
    return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
  }, [report, scopedVisits, scopedReadings, scopedWorkOrders, scopedInvoices]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports Centre"
        subtitle="Filtered operational, reading, equipment and billing reports matching underlying stored rows."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportRowsToCSV(`leo-poolcare-${report}.csv`, exportData)}
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportRowsToExcel(`leo-poolcare-${report}.xlsx`, report, exportData)}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
          </>
        }
      />

      <div className="no-print flex flex-wrap gap-2">
        {(
          [
            ['operations', 'Visit Compliance & Schedule'],
            ['readings', 'Recorded Reading Exceptions'],
            ['equipment', 'Equipment Work Orders'],
            ['billing', 'Billing & Collections (INR)'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setReport(key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              report === key
                ? 'bg-sky-700 text-white shadow-xs'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Status Distribution</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="#0284c7" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-7 grid grid-cols-2 gap-3 sm:grid-cols-3 content-center">
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Active Pools</div>
            <div className="mt-1 text-xl font-bold">{metrics.poolsServiced}</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Completion Rate</div>
            <div className="mt-1 text-xl font-bold">{metrics.visitCompletionRate}%</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Overdue Visits</div>
            <div className="mt-1 text-xl font-bold text-rose-600">{metrics.visitsOverdue}</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Reading Exceptions</div>
            <div className="mt-1 text-xl font-bold text-amber-600">{metrics.readingExceptions}</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Billed (Demo)</div>
            <div className="mt-1 text-lg font-bold">{formatINR(metrics.revenueBilled)}</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-secondary)]">Collected</div>
            <div className="mt-1 text-lg font-bold text-emerald-700">{formatINR(metrics.revenueCollected)}</div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-xs font-bold text-[var(--text-primary)]">
          Underlying Records ({exportData.length} rows — matches exported CSV/Excel)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase text-[var(--text-secondary)]">
              <tr>
                {Object.keys(exportData[0] ?? { Record: '' }).map((k) => (
                  <th key={k} className="px-4 py-2.5">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {exportData.map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--bg-subtle)]/40">
                  {Object.entries(row).map(([k, val]) => (
                    <td key={k} className="px-4 py-2.5 whitespace-nowrap">
                      {k === 'Status' ? (
                        <StatusBadge status={String(val)} />
                      ) : k.endsWith('INR') ? (
                        formatINR(Number(val))
                      ) : k === 'Date' ? (
                        formatDate(String(val))
                      ) : (
                        String(val)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
