import React, { useMemo, useState } from 'react';
import {
  Plus,
  FlaskConical,
  Download,
  CheckCircle2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV } from '@/lib/export';
import { formatDate, formatDateTime } from '@/lib/utils';
import type { WaterReading } from '@/types/domain';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

export function ReadingsPage() {
  const store = usePoolCareStore();
  const { settings } = store;
  const canCreate = canAccess(settings.activeRoleId, 'readings', 'create');
  const canReview = canAccess(settings.activeRoleId, 'readings', 'review');

  const scopedPools = useMemo(
    () => filterByBranch(store.pools, settings.activeBranchId).filter((p) => !p.archived),
    [store.pools, settings.activeBranchId]
  );
  const scopedVisits = useMemo(
    () => filterByBranch(store.visits, settings.activeBranchId),
    [store.visits, settings.activeBranchId]
  );
  const scopedReadings = useMemo(
    () => filterByBranch(store.readings, settings.activeBranchId).filter((r) => !r.archived),
    [store.readings, settings.activeBranchId]
  );

  const [search, setSearch] = useState('');
  const [paramFilter, setParamFilter] = useState(settings.parameterPresets[0]?.label ?? 'pH Index (Entered)');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<WaterReading | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [formError, setFormError] = useState('');

  // Form
  const [poolId, setPoolId] = useState(scopedPools[0]?.id ?? '');
  const [visitId, setVisitId] = useState('');
  const [parameterLabel, setParameterLabel] = useState(settings.parameterPresets[0]?.label ?? 'pH Index (Entered)');
  const [enteredValue, setEnteredValue] = useState('7.4');
  const [unit, setUnit] = useState(settings.parameterPresets[0]?.unit ?? 'pH');
  const [bandMin, setBandMin] = useState(String(settings.parameterPresets[0]?.bandMin ?? 7.2));
  const [bandMax, setBandMax] = useState(String(settings.parameterPresets[0]?.bandMax ?? 7.6));
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [observation, setObservation] = useState('');

  function applyPreset(label: string) {
    setParameterLabel(label);
    const preset = settings.parameterPresets.find((p) => p.label === label);
    if (preset) {
      setUnit(preset.unit);
      setBandMin(String(preset.bandMin));
      setBandMax(String(preset.bandMax));
    }
  }

  const filteredReadings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedReadings.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (q && !`${r.refCode} ${r.poolRef} ${r.parameterLabel} ${r.observation}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedReadings, search, statusFilter]);

  const chartReadings = useMemo(() => {
    return scopedReadings
      .filter((r) => r.parameterLabel === paramFilter)
      .slice()
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((r) => ({
        name: `${r.poolRef} · ${formatDate(r.recordedAt, 'dd MMM')}`,
        value: r.enteredValue,
        bandMin: r.bandMin,
        bandMax: r.bandMax,
      }));
  }, [scopedReadings, paramFilter]);

  const activePreset = settings.parameterPresets.find((p) => p.label === paramFilter);

  function handleLogReading(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const pool = store.pools.find((p) => p.id === poolId);
    if (!pool) {
      setFormError('Select a valid pool.');
      return;
    }
    const val = Number(enteredValue);
    const min = Number(bandMin);
    const max = Number(bandMax);
    if (!Number.isFinite(val) || !Number.isFinite(min) || !Number.isFinite(max)) {
      setFormError('Entered value and comparison band bounds must be valid numbers.');
      return;
    }
    const res = store.logReading({
      branchId: pool.branchId,
      poolId: pool.id,
      visitId: visitId || undefined,
      recordedAt: new Date(recordedAt).toISOString(),
      parameterLabel,
      enteredValue: val,
      unit,
      bandMin: min,
      bandMax: max,
      bandLabel: `${min} – ${max} ${unit} (Operator Config)`,
      observation: observation.trim() || 'Fictional manual reading entered.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to log reading.');
      return;
    }
    setModalOpen(false);
    setObservation('');
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    store.reviewReading(reviewTarget.id, reviewNote.trim() || 'Reviewed manually in demo.');
    setReviewTarget(null);
    setReviewNote('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Water Reading Logs"
        subtitle="Plot manually recorded fictional measurements against operator-configured comparison bands. No dosing, chemical adjustments, or safe-water recommendations."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportRowsToCSV(
                  'leo-poolcare-readings.csv',
                  filteredReadings.map((r) => ({
                    Ref: r.refCode,
                    Pool: r.poolRef,
                    Visit: r.visitRef ?? '',
                    RecordedAt: formatDateTime(r.recordedAt),
                    Parameter: r.parameterLabel,
                    Value: r.enteredValue,
                    Unit: r.unit,
                    ComparisonBand: r.bandLabel,
                    Status: r.status,
                    Reviewer: r.reviewerName ?? '',
                    Observation: r.observation,
                  }))
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setFormError('');
                  setPoolId(scopedPools[0]?.id ?? '');
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Log Reading
              </Button>
            )}
          </>
        }
      />

      {/* Disclaimer Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
        <div>
          <strong>Record-Only Demonstration:</strong> Comparison bands shown here are user-entered
          placeholders. LEO PoolCare does not certify water quality, calculate dosing, or provide
          chemical treatment or safety advice.
        </div>
      </div>

      {/* Chart Card */}
      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Recorded Reading Series
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Dashed lines indicate operator-configured comparison band bounds
            </p>
          </div>
          <select
            value={paramFilter}
            onChange={(e) => setParamFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            {settings.parameterPresets.map((p) => (
              <option key={p.label} value={p.label}>
                {p.label} ({p.unit})
              </option>
            ))}
          </select>
        </div>

        <div className="h-60 w-full">
          {chartReadings.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartReadings} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                {activePreset && (
                  <>
                    <ReferenceLine
                      y={activePreset.bandMax}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: `Max ${activePreset.bandMax}`, fontSize: 10, fill: '#b45309' }}
                    />
                    <ReferenceLine
                      y={activePreset.bandMin}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: `Min ${activePreset.bandMin}`, fontSize: 10, fill: '#b45309' }}
                    />
                  </>
                )}
                <Line
                  type="monotone"
                  dataKey="value"
                  name="Entered Value"
                  stroke="#0284c7"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#0284c7' }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[var(--text-secondary)]">
              No readings recorded for "{paramFilter}" in the selected branch.
            </div>
          )}
        </div>
      </Card>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref, pool, parameter..."
            className={`${inputCls} pl-8 py-1.5 text-xs`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="ALL">All Statuses</option>
          <option value="Exception Logged">Exception Logged</option>
          <option value="Within Band">Within Band</option>
          <option value="Reviewed">Reviewed</option>
        </select>
      </div>

      {/* Readings Table */}
      {filteredReadings.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title="No water readings found"
          description="Log a fictional manual reading against any active pool profile."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Pool</th>
                  <th className="px-4 py-3">Visit</th>
                  <th className="px-4 py-3">Recorded</th>
                  <th className="px-4 py-3">Parameter</th>
                  <th className="px-4 py-3">Entered Value</th>
                  <th className="px-4 py-3">Configured Band</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reviewer</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredReadings.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {r.refCode}
                    </td>
                    <td className="px-4 py-3 font-mono">{r.poolRef}</td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {r.visitRef ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDateTime(r.recordedAt)}
                    </td>
                    <td className="px-4 py-3 font-medium">{r.parameterLabel}</td>
                    <td className="px-4 py-3 font-bold">
                      {r.enteredValue} {r.unit}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {r.bandMin}–{r.bandMax} {r.unit}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {r.reviewerName ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {canReview && r.status === 'Exception Logged' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setReviewTarget(r);
                            setReviewNote('');
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Review
                        </Button>
                      ) : (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {r.reviewNote ? 'Noted' : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Log Reading Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Fictional Water Reading"
        subtitle="Values outside the operator-configured comparison band are automatically flagged as Exception Logged."
      >
        <form onSubmit={handleLogReading} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Pool Profile" required>
              <select value={poolId} onChange={(e) => setPoolId(e.target.value)} className={inputCls}>
                {scopedPools.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.refCode} · {p.poolIdLabel}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linked Visit (Optional)">
              <select value={visitId} onChange={(e) => setVisitId(e.target.value)} className={inputCls}>
                <option value="">No visit linked</option>
                {scopedVisits
                  .filter((v) => !poolId || v.poolId === poolId)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.refCode} · {v.scheduledDate} ({v.status})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Parameter Label" required>
              <select value={parameterLabel} onChange={(e) => applyPreset(e.target.value)} className={inputCls}>
                {settings.parameterPresets.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date / Time" required>
              <input type="datetime-local" value={recordedAt} onChange={(e) => setRecordedAt(e.target.value)} required className={inputCls} />
            </Field>
            <Field label={`Entered Value (${unit})`} required>
              <input type="number" step="any" value={enteredValue} onChange={(e) => setEnteredValue(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Unit" required>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Comparison Band Min" required>
              <input type="number" step="any" value={bandMin} onChange={(e) => setBandMin(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Comparison Band Max" required>
              <input type="number" step="any" value={bandMax} onChange={(e) => setBandMax(e.target.value)} required className={inputCls} />
            </Field>
          </div>
          <Field label="Observation Note">
            <textarea
              rows={2}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Fictional measurement note..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Reading Log</Button>
          </div>
        </form>
      </Modal>

      {/* Supervisor Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget ? `Review Reading ${reviewTarget.refCode}` : ''}
        subtitle="Administrative review only — never implies real-world safety clearance."
        size="sm"
      >
        <form onSubmit={handleReviewSubmit} className="space-y-3">
          {reviewTarget && (
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs">
              <div>
                <strong>{reviewTarget.parameterLabel}:</strong> {reviewTarget.enteredValue}{' '}
                {reviewTarget.unit}
              </div>
              <div className="text-[var(--text-secondary)]">
                Configured band: {reviewTarget.bandMin}–{reviewTarget.bandMax} {reviewTarget.unit}
              </div>
            </div>
          )}
          <Field label="Supervisor Review Note" required>
            <textarea
              rows={3}
              required
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Record administrative review outcome..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Mark Reviewed
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
