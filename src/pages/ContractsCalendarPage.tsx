import React, { useMemo, useState } from 'react';
import {
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
} from 'date-fns';
import {
  CalendarDays,
  FileText,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Download,
} from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { formatDate, formatINR, todayISO } from '@/lib/utils';
import { exportRowsToCSV } from '@/lib/export';
import type { ServiceFrequency, VisitRecord } from '@/types/domain';
import {
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  SlideOver,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

const TIME_SLOTS = [
  '06:00–07:30',
  '06:30–08:00',
  '07:00–08:30',
  '07:30–09:00',
  '08:00–09:30',
  '08:30–10:00',
  '09:00–10:30',
  '10:00–11:00',
  '14:00–15:30',
];

export function ContractsCalendarPage() {
  const store = usePoolCareStore();
  const { settings, branches, staff } = store;
  const canCreate = canAccess(settings.activeRoleId, 'contracts', 'create');
  const canEdit = canAccess(settings.activeRoleId, 'contracts', 'edit');

  const [tab, setTab] = useState<'calendar' | 'contracts'>('calendar');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState<VisitRecord | null>(null);
  const [formError, setFormError] = useState('');

  // Contract form
  const scopedPools = useMemo(
    () => filterByBranch(store.pools, settings.activeBranchId).filter((p) => !p.archived),
    [store.pools, settings.activeBranchId]
  );
  const scopedContracts = useMemo(
    () => filterByBranch(store.contracts, settings.activeBranchId).filter((c) => !c.archived),
    [store.contracts, settings.activeBranchId]
  );
  const scopedVisits = useMemo(
    () => filterByBranch(store.visits, settings.activeBranchId),
    [store.visits, settings.activeBranchId]
  );

  const [cPoolId, setCPoolId] = useState(scopedPools[0]?.id ?? '');
  const [cPackage, setCPackage] = useState(settings.servicePackages[0] ?? 'Essential Weekly Care');
  const [cFreq, setCFreq] = useState<ServiceFrequency>('Weekly');
  const [cStart, setCStart] = useState(todayISO());
  const [cEnd, setCEnd] = useState(() => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + 6);
    return dt.toISOString().slice(0, 10);
  });
  const [cRenewal, setCRenewal] = useState(() => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + 5);
    return dt.toISOString().slice(0, 10);
  });
  const [cFee, setCFee] = useState('14000');
  const [cStaffId, setCStaffId] = useState(staff.find((s) => s.roleId === 'technician')?.id ?? staff[0]?.id ?? '');
  const [cWindow, setCWindow] = useState(TIME_SLOTS[3]);
  const [cAutoGen, setCAutoGen] = useState(true);

  // Visit form
  const [vContractId, setVContractId] = useState(scopedContracts[0]?.id ?? '');
  const [vDate, setVDate] = useState(todayISO());
  const [vSlot, setVSlot] = useState(TIME_SLOTS[3]);
  const [vStaffId, setVStaffId] = useState(staff.find((s) => s.roleId === 'technician')?.id ?? staff[0]?.id ?? '');
  const [vNote, setVNote] = useState('');

  // Reschedule state inside SlideOver
  const [rDate, setRDate] = useState('');
  const [rSlot, setRSlot] = useState('');
  const [rError, setRError] = useState('');

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const filteredContracts = useMemo(() => {
    if (statusFilter === 'ALL') return scopedContracts;
    return scopedContracts.filter((c) => c.status === statusFilter);
  }, [scopedContracts, statusFilter]);

  function handleCreateContract(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const pool = store.pools.find((p) => p.id === cPoolId);
    if (!pool) {
      setFormError('Select a valid pool.');
      return;
    }
    const res = store.createContract(
      {
        branchId: pool.branchId,
        poolId: pool.id,
        packageName: cPackage,
        serviceFrequency: cFreq,
        startDate: cStart,
        endDate: cEnd,
        renewalDate: cRenewal,
        monthlyFee: Number(cFee),
        assignedStaffId: cStaffId,
        status: 'Active',
        preferredDay: 'Scheduled',
        preferredWindow: cWindow,
        notes: 'Created from Contracts & Visit Calendar.',
      },
      cAutoGen
    );
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save contract.');
      return;
    }
    setContractModalOpen(false);
  }

  function handleScheduleVisit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const contract = store.contracts.find((c) => c.id === vContractId);
    if (!contract) {
      setFormError('Select a valid contract.');
      return;
    }
    const res = store.scheduleVisit({
      branchId: contract.branchId,
      contractId: contract.id,
      poolId: contract.poolId,
      scheduledDate: vDate,
      timeSlot: vSlot,
      assignedStaffId: vStaffId,
      status: 'Scheduled',
      checklistResult: 'Pending',
      summaryNote: vNote.trim() || 'Manual visit scheduled.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not schedule visit.');
      return;
    }
    setVisitModalOpen(false);
    setVNote('');
  }

  function openVisitDetail(v: VisitRecord) {
    setSelectedVisit(v);
    setRDate(v.scheduledDate);
    setRSlot(v.timeSlot);
    setRError('');
  }

  function handleReschedule() {
    if (!selectedVisit) return;
    setRError('');
    const res = store.rescheduleVisit(selectedVisit.id, rDate, rSlot);
    if (!res.ok) {
      setRError(res.error ?? 'Overlap detected.');
      return;
    }
    setSelectedVisit({ ...selectedVisit, scheduledDate: rDate, timeSlot: rSlot, status: selectedVisit.status === 'Overdue' ? 'Scheduled' : selectedVisit.status });
  }

  function exportContracts() {
    exportRowsToCSV(
      'leo-poolcare-contracts.csv',
      filteredContracts.map((c) => ({
        Ref: c.refCode,
        Pool: c.poolRef,
        Package: c.packageName,
        Frequency: c.serviceFrequency,
        StartDate: c.startDate,
        EndDate: c.endDate,
        RenewalDate: c.renewalDate,
        MonthlyFeeINR: c.monthlyFee,
        AssignedStaff: c.assignedStaffName,
        Status: c.status,
      }))
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contracts & Visit Calendar"
        subtitle="Generate service schedules from operator-entered policies and detect staff/time-slot overlaps automatically."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportContracts}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            {canCreate && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFormError('');
                    setVContractId(scopedContracts[0]?.id ?? '');
                    setVisitModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Schedule Visit
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setFormError('');
                    setCPoolId(scopedPools[0]?.id ?? '');
                    setContractModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Contract
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          <button
            onClick={() => setTab('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'calendar' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Visit Calendar ({scopedVisits.length})
          </button>
          <button
            onClick={() => setTab('contracts')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'contracts' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Contracts ({scopedContracts.length})
          </button>
        </div>

        {tab === 'contracts' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Renewal Due">Renewal Due</option>
            <option value="On Hold">On Hold</option>
            <option value="Draft">Draft</option>
          </select>
        )}
      </div>

      {tab === 'calendar' ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="min-w-36 text-center text-sm font-bold text-[var(--text-primary)]">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <Button variant="outline" size="sm" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setCurrentMonth(new Date())}>
              Today
            </Button>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-2">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const key = format(day, 'yyyy-MM-dd');
                  const dayVisits = scopedVisits.filter((v) => v.scheduledDate === key);
                  const isToday = isSameDay(day, new Date());
                  const inMonth = isSameMonth(day, currentMonth);
                  return (
                    <div
                      key={key}
                      className={`min-h-[110px] border-r border-b border-[var(--border-subtle)] p-1.5 ${
                        !inMonth ? 'bg-[var(--bg-subtle)]/35 opacity-60' : ''
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isToday ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {format(day, 'd')}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayVisits.map((v) => {
                          const chipTone =
                            v.status === 'Overdue' || v.status === 'Exception'
                              ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800'
                              : v.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800'
                                : 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800';
                          return (
                            <button
                              key={v.id}
                              onClick={() => openVisitDetail(v)}
                              className={`block w-full truncate rounded border px-1.5 py-1 text-left text-[10px] font-medium transition-opacity hover:opacity-85 cursor-pointer ${chipTone}`}
                            >
                              <span className="font-mono font-bold">{v.poolRef}</span> · {v.timeSlot}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">Contract</th>
                  <th className="px-4 py-3">Pool</th>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Frequency</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Monthly Fee</th>
                  <th className="px-4 py-3">Assigned Staff</th>
                  <th className="px-4 py-3">Renewal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Branch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredContracts.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {c.refCode}
                    </td>
                    <td className="px-4 py-3 font-mono">{c.poolRef}</td>
                    <td className="px-4 py-3 font-medium">{c.packageName}</td>
                    <td className="px-4 py-3">{c.serviceFrequency}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDate(c.startDate)} → {formatDate(c.endDate)}
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatINR(c.monthlyFee)}</td>
                    <td className="px-4 py-3">{c.assignedStaffName}</td>
                    <td className="px-4 py-3">{formatDate(c.renewalDate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-right text-[11px] text-[var(--text-secondary)]">
                      {branches.find((b) => b.id === c.branchId)?.code}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Contract Modal */}
      <Modal
        open={contractModalOpen}
        onClose={() => setContractModalOpen(false)}
        title="Create Service Contract"
        subtitle="Generates initial scheduled visits based on the selected frequency policy."
      >
        <form onSubmit={handleCreateContract} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Pool Profile" required>
              <select value={cPoolId} onChange={(e) => setCPoolId(e.target.value)} className={inputCls}>
                {scopedPools.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.refCode} · {p.poolIdLabel} ({p.customerName})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service Package" required>
              <select value={cPackage} onChange={(e) => setCPackage(e.target.value)} className={inputCls}>
                {settings.servicePackages.map((pkg) => (
                  <option key={pkg} value={pkg}>
                    {pkg}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service Frequency" required>
              <select value={cFreq} onChange={(e) => setCFreq(e.target.value as ServiceFrequency)} className={inputCls}>
                <option value="Weekly">Weekly</option>
                <option value="Twice Weekly">Twice Weekly</option>
                <option value="Bi-Weekly">Bi-Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </Field>
            <Field label="Monthly Fee (INR)" required>
              <input type="number" min="0" value={cFee} onChange={(e) => setCFee(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Start Date" required>
              <input type="date" value={cStart} onChange={(e) => setCStart(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="End Date" required>
              <input type="date" value={cEnd} onChange={(e) => setCEnd(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Renewal Date" required>
              <input type="date" value={cRenewal} onChange={(e) => setCRenewal(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Assigned Staff" required>
              <select value={cStaffId} onChange={(e) => setCStaffId(e.target.value)} className={inputCls}>
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.code})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Preferred Time Window" required>
              <select value={cWindow} onChange={(e) => setCWindow(e.target.value)} className={inputCls}>
                {TIME_SLOTS.map((ts) => (
                  <option key={ts} value={ts}>
                    {ts}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
            <input type="checkbox" checked={cAutoGen} onChange={(e) => setCAutoGen(e.target.checked)} />
            Auto-generate initial 6 visit slots on the calendar
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setContractModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Contract</Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Visit Modal */}
      <Modal
        open={visitModalOpen}
        onClose={() => setVisitModalOpen(false)}
        title="Schedule Service Visit"
        subtitle="Overlap validation blocks double-booking the same staff member and time slot."
        size="md"
      >
        <form onSubmit={handleScheduleVisit} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {formError}
            </div>
          )}
          <Field label="Contract" required>
            <select value={vContractId} onChange={(e) => setVContractId(e.target.value)} className={inputCls}>
              {scopedContracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.refCode} · {c.poolRef} ({c.packageName})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Scheduled Date" required>
              <input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Time Slot" required>
              <select value={vSlot} onChange={(e) => setVSlot(e.target.value)} className={inputCls}>
                {TIME_SLOTS.map((ts) => (
                  <option key={ts} value={ts}>
                    {ts}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Assigned Staff" required>
            <select value={vStaffId} onChange={(e) => setVStaffId(e.target.value)} className={inputCls}>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Visit Note">
            <textarea rows={2} value={vNote} onChange={(e) => setVNote(e.target.value)} className={inputCls} placeholder="Optional access or checklist note..." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setVisitModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Schedule Visit</Button>
          </div>
        </form>
      </Modal>

      {/* Visit Detail & Reschedule SlideOver */}
      <SlideOver
        open={Boolean(selectedVisit)}
        onClose={() => setSelectedVisit(null)}
        title={selectedVisit ? `Visit ${selectedVisit.refCode}` : ''}
        subtitle={selectedVisit ? `${selectedVisit.poolRef} · Contract ${selectedVisit.contractRef}` : ''}
      >
        {selectedVisit && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selectedVisit.status} />
              <span className="text-[var(--text-secondary)]">
                Checklist: <strong>{selectedVisit.checklistResult}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-subtle)] p-3.5">
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Date</div>
                <div className="font-semibold">{formatDate(selectedVisit.scheduledDate)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Time Slot</div>
                <div className="font-semibold">{selectedVisit.timeSlot}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Technician</div>
                <div className="font-semibold">{selectedVisit.assignedStaffName}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Pool</div>
                <div className="font-mono font-semibold">{selectedVisit.poolRef}</div>
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-semibold">Summary Note</div>
              <p className="rounded-lg border border-[var(--border-subtle)] p-2.5 text-[var(--text-secondary)]">
                {selectedVisit.summaryNote}
              </p>
            </div>

            {canEdit && (
              <>
                <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <Button
                    size="sm"
                    onClick={() => {
                      store.updateVisitStatus(selectedVisit.id, 'Completed', 'Recorded Complete');
                      setSelectedVisit({ ...selectedVisit, status: 'Completed', checklistResult: 'Recorded Complete' });
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Completed
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      store.updateVisitStatus(selectedVisit.id, 'Overdue');
                      setSelectedVisit({ ...selectedVisit, status: 'Overdue' });
                    }}
                  >
                    Flag Overdue
                  </Button>
                </div>

                <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-3.5">
                  <h4 className="font-bold text-[var(--text-primary)]">Reschedule Visit (Overlap Checked)</h4>
                  {rError && <p className="text-rose-600">{rError}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} className={inputCls} />
                    <select value={rSlot} onChange={(e) => setRSlot(e.target.value)} className={inputCls}>
                      {TIME_SLOTS.map((ts) => (
                        <option key={ts} value={ts}>
                          {ts}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button size="sm" variant="secondary" onClick={handleReschedule}>
                    Save New Slot
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </SlideOver>
    </div>
  );
}
