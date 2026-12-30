import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  Waves,
  Download,
  Archive,
  RotateCcw,
  Pencil,
  Eye,
  MapPin,
  Clock,
  Wrench,
} from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/export';
import { formatDate } from '@/lib/utils';
import type { PoolProfile, PoolStatus, PoolTypeLabel } from '@/types/domain';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SlideOver,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

const POOL_TYPES: PoolTypeLabel[] = [
  'Residential Villa',
  'Apartment Complex',
  'Clubhouse',
  'Boutique Hotel',
  'Training Lap Pool',
  'Kids Splash Pool',
];

const POOL_STATUSES: PoolStatus[] = ['Active', 'Onboarding', 'Paused', 'Archived'];

export function PoolsPage() {
  const store = usePoolCareStore();
  const { settings, branches, customers } = store;
  const canCreate = canAccess(settings.activeRoleId, 'pools', 'create');
  const canEdit = canAccess(settings.activeRoleId, 'pools', 'edit');
  const canArchive = canAccess(settings.activeRoleId, 'pools', 'archive');

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPool, setEditingPool] = useState<PoolProfile | null>(null);
  const [detailPool, setDetailPool] = useState<PoolProfile | null>(null);
  const [formError, setFormError] = useState('');

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerSite, setNewCustomerSite] = useState('');
  const [newCustomerContact, setNewCustomerContact] = useState('');

  // Form state
  const [branchId, setBranchId] = useState(
    settings.activeBranchId !== 'ALL' ? settings.activeBranchId : branches[0]?.id ?? ''
  );
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [site, setSite] = useState('');
  const [poolIdLabel, setPoolIdLabel] = useState('');
  const [typeLabel, setTypeLabel] = useState<PoolTypeLabel>('Apartment Complex');
  const [volumeValue, setVolumeValue] = useState('120');
  const [volumeUnit, setVolumeUnit] = useState<'litres' | 'kilolitres'>('kilolitres');
  const [dimensionsLabel, setDimensionsLabel] = useState('');
  const [accessSlot, setAccessSlot] = useState('Mon/Thu 07:30–09:00');
  const [status, setStatus] = useState<PoolStatus>('Active');
  const [notes, setNotes] = useState('');

  const scopedPools = useMemo(
    () => filterByBranch(store.pools, settings.activeBranchId),
    [store.pools, settings.activeBranchId]
  );

  const filteredPools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedPools.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && p.typeLabel !== typeFilter) return false;
      if (q) {
        const hay = `${p.refCode} ${p.poolIdLabel} ${p.customerName} ${p.site} ${p.typeLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedPools, search, statusFilter, typeFilter, showArchived]);

  function openCreate() {
    setEditingPool(null);
    setFormError('');
    const defaultBranch =
      settings.activeBranchId !== 'ALL' ? settings.activeBranchId : branches[0]?.id ?? '';
    setBranchId(defaultBranch);
    setCustomerId(customers.find((c) => c.branchId === defaultBranch)?.id ?? customers[0]?.id ?? '');
    setSite('');
    setPoolIdLabel('');
    setTypeLabel('Apartment Complex');
    setVolumeValue('100');
    setVolumeUnit('kilolitres');
    setDimensionsLabel('');
    setAccessSlot('Mon/Thu 07:30–09:00');
    setStatus('Active');
    setNotes('');
    setModalOpen(true);
  }

  function openEdit(pool: PoolProfile) {
    setEditingPool(pool);
    setFormError('');
    setBranchId(pool.branchId);
    setCustomerId(pool.customerId);
    setSite(pool.site);
    setPoolIdLabel(pool.poolIdLabel);
    setTypeLabel(pool.typeLabel);
    setVolumeValue(String(pool.volumeValue));
    setVolumeUnit(pool.volumeUnit);
    setDimensionsLabel(pool.dimensionsLabel);
    setAccessSlot(pool.accessSlot);
    setStatus(pool.status);
    setNotes(pool.notes);
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const numVol = Number(volumeValue);
    if (!Number.isFinite(numVol) || numVol <= 0) {
      setFormError('Volume must be a positive number.');
      return;
    }
    if (editingPool) {
      const res = store.updatePool(editingPool.id, {
        branchId,
        customerId,
        site: site.trim(),
        poolIdLabel: poolIdLabel.trim(),
        typeLabel,
        volumeValue: numVol,
        volumeUnit,
        dimensionsLabel: dimensionsLabel.trim(),
        accessSlot: accessSlot.trim(),
        status,
        notes: notes.trim(),
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Could not update pool.');
        return;
      }
    } else {
      const res = store.createPool({
        branchId,
        customerId,
        site: site.trim(),
        poolIdLabel: poolIdLabel.trim(),
        typeLabel,
        volumeValue: numVol,
        volumeUnit,
        dimensionsLabel: dimensionsLabel.trim(),
        equipmentRefs: [],
        accessSlot: accessSlot.trim(),
        status,
        notes: notes.trim(),
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Could not create pool.');
        return;
      }
    }
    setModalOpen(false);
  }

  function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    const res = store.addCustomer({
      name: newCustomerName.trim(),
      contactAlias: newCustomerContact.trim() || 'Facility Desk',
      siteLabel: newCustomerSite.trim() || 'Site Label',
      branchId,
      phonePlaceholder: '+91-90000-00000',
      emailPlaceholder: 'customer@demo.local',
      active: true,
    });
    if (res.ok && res.id) {
      setCustomerId(res.id);
      setNewCustomerName('');
      setNewCustomerSite('');
      setNewCustomerContact('');
      setCustomerModalOpen(false);
    }
  }

  function handleExport(kind: 'csv' | 'xlsx') {
    const rows = filteredPools.map((p) => ({
      RefCode: p.refCode,
      Customer: p.customerName,
      Site: p.site,
      PoolID: p.poolIdLabel,
      Type: p.typeLabel,
      Volume: `${p.volumeValue} ${p.volumeUnit}`,
      AccessSlot: p.accessSlot,
      EquipmentRefs: p.equipmentRefs.join(', '),
      Status: p.status,
      Updated: formatDate(p.updatedAt),
    }));
    if (kind === 'csv') exportRowsToCSV('leo-poolcare-pools.csv', rows);
    else exportRowsToExcel('leo-poolcare-pools.xlsx', 'Pools', rows);
  }

  const detailContracts = detailPool
    ? store.contracts.filter((c) => c.poolId === detailPool.id)
    : [];
  const detailReadings = detailPool
    ? store.readings.filter((r) => r.poolId === detailPool.id && !r.archived)
    : [];
  const detailEquipment = detailPool
    ? store.equipment.filter((e) => e.poolId === detailPool.id && !e.archived)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clients & Pool Registry"
        subtitle="Fictional pool asset profiles, entered volumes, access slots and linked equipment references. No design, health or safety advice."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add Pool Profile
              </Button>
            )}
          </>
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, pool ID, customer, site..."
                className={`${inputCls} pl-8 py-1.5 text-xs`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="ALL">All Statuses</option>
              {POOL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="ALL">All Pool Types</option>
              {POOL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show archived
            </label>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] p-0.5 self-start">
            <button
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-sky-700 text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Pool Cards
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-sky-700 text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
        </div>
      </Card>

      {filteredPools.length === 0 ? (
        <EmptyState
          icon={<Waves className="h-6 w-6" />}
          title="No pool profiles found"
          description="Try clearing filters or create a new fictional pool profile to begin the service workflow."
          action={
            canCreate ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add Pool Profile
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredPools.map((pool) => {
            const branch = branches.find((b) => b.id === pool.branchId);
            const activeContract = store.contracts.find(
              (c) => c.poolId === pool.id && !c.archived && (c.status === 'Active' || c.status === 'Renewal Due')
            );
            return (
              <Card key={pool.id} className="overflow-hidden transition-shadow hover:shadow-md">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-gradient-to-r from-sky-700 to-cyan-700 px-4 py-3 text-white">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-100">
                        {pool.refCode}
                      </span>
                      <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">
                        {branch?.code ?? 'BR'}
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-sm font-bold">{pool.poolIdLabel}</h3>
                  </div>
                  <StatusBadge status={pool.status} className="bg-white/95 text-slate-900 ring-0" />
                </div>

                <div className="space-y-3 p-4">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {pool.customerName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                      <span className="truncate">{pool.site}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                        Type Label
                      </div>
                      <div className="font-medium text-[var(--text-primary)]">{pool.typeLabel}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                        Volume (Entered)
                      </div>
                      <div className="font-medium text-[var(--text-primary)]">
                        {pool.volumeValue.toLocaleString('en-IN')} {pool.volumeUnit}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-sky-600" />
                      {pool.accessSlot}
                    </span>
                    <span className="flex items-center gap-1">
                      <Wrench className="h-3.5 w-3.5 text-sky-600" />
                      {pool.equipmentRefs.length} asset(s)
                    </span>
                  </div>

                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Active Contract:{' '}
                    {activeContract ? (
                      <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                        {activeContract.refCode} ({activeContract.serviceFrequency})
                      </span>
                    ) : (
                      <span className="italic">None linked</span>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                    <Button variant="ghost" size="sm" onClick={() => setDetailPool(pool)}>
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </Button>
                    {canEdit && (
                      <Button variant="outline" size="sm" onClick={() => openEdit(pool)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    )}
                    {canArchive && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const res = store.toggleArchivePool(pool.id);
                          if (!res.ok) store.pushToast({ tone: 'error', title: 'Blocked', description: res.error });
                        }}
                      >
                        {pool.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Pool ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Volume (Entered)</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredPools.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {p.refCode}
                    </td>
                    <td className="px-4 py-3 font-medium">{p.customerName}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{p.site}</td>
                    <td className="px-4 py-3 font-mono">{p.poolIdLabel}</td>
                    <td className="px-4 py-3">{p.typeLabel}</td>
                    <td className="px-4 py-3">
                      {p.volumeValue.toLocaleString('en-IN')} {p.volumeUnit}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {p.equipmentRefs.join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDate(p.updatedAt, settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => setDetailPool(p)}
                        className="mr-2 font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
                      >
                        View
                      </button>
                      {canEdit && (
                        <button
                          onClick={() => openEdit(p)}
                          className="font-medium text-slate-600 hover:underline dark:text-slate-300 cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create/Edit Pool Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPool ? `Edit Pool Profile ${editingPool.refCode}` : 'Create Pool Profile'}
        subtitle="Administrative fictional pool record only."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Branch" required>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputCls}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Customer" required>
              <div className="flex gap-2">
                <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button type="button" variant="outline" size="sm" onClick={() => setCustomerModalOpen(true)}>
                  + New
                </Button>
              </div>
            </Field>
            <Field label="Pool ID Label" required hint="Unique readable code, e.g. ECR-MAIN-02">
              <input
                value={poolIdLabel}
                onChange={(e) => setPoolIdLabel(e.target.value)}
                required
                placeholder="ECR-VILLA-03"
                className={inputCls}
              />
            </Field>
            <Field label="Site / Location Label" required>
              <input
                value={site}
                onChange={(e) => setSite(e.target.value)}
                required
                placeholder="Injambakkam East Wing"
                className={inputCls}
              />
            </Field>
            <Field label="Type Label" required>
              <select value={typeLabel} onChange={(e) => setTypeLabel(e.target.value as PoolTypeLabel)} className={inputCls}>
                {POOL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status" required>
              <select value={status} onChange={(e) => setStatus(e.target.value as PoolStatus)} className={inputCls}>
                <option value="Active">Active</option>
                <option value="Onboarding">Onboarding</option>
                <option value="Paused">Paused</option>
              </select>
            </Field>
            <Field label="Volume (As Entered)" required>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={volumeValue}
                  onChange={(e) => setVolumeValue(e.target.value)}
                  required
                  className={inputCls}
                />
                <select
                  value={volumeUnit}
                  onChange={(e) => setVolumeUnit(e.target.value as 'litres' | 'kilolitres')}
                  className={`${inputCls} w-36`}
                >
                  <option value="kilolitres">kilolitres</option>
                  <option value="litres">litres</option>
                </select>
              </div>
            </Field>
            <Field label="Preferred Access Slot" required>
              <input
                value={accessSlot}
                onChange={(e) => setAccessSlot(e.target.value)}
                required
                placeholder="Mon/Thu 07:30–09:00"
                className={inputCls}
              />
            </Field>
            <Field label="Dimensions Label">
              <input
                value={dimensionsLabel}
                onChange={(e) => setDimensionsLabel(e.target.value)}
                placeholder="12m × 6m (entered)"
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Notes">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fictional access or registry note..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingPool ? 'Save Changes' : 'Create Pool Profile'}</Button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Customer Alias Modal */}
      <Modal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        title="Add Customer Alias"
        subtitle="Fictional demo customer reference only."
        size="sm"
      >
        <form onSubmit={handleAddCustomer} className="space-y-3">
          <Field label="Customer Name" required>
            <input
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              required
              placeholder="Palm Grove Enclave Demo"
              className={inputCls}
            />
          </Field>
          <Field label="Site Label">
            <input
              value={newCustomerSite}
              onChange={(e) => setNewCustomerSite(e.target.value)}
              placeholder="OMR Sholinganallur"
              className={inputCls}
            />
          </Field>
          <Field label="Contact Alias">
            <input
              value={newCustomerContact}
              onChange={(e) => setNewCustomerContact(e.target.value)}
              placeholder="Facility Desk"
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={() => setCustomerModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Add Customer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Linked Detail Slide-Over */}
      <SlideOver
        open={Boolean(detailPool)}
        onClose={() => setDetailPool(null)}
        title={detailPool ? `${detailPool.refCode} · ${detailPool.poolIdLabel}` : ''}
        subtitle={detailPool ? `${detailPool.customerName} — ${detailPool.site}` : ''}
      >
        {detailPool && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={detailPool.status} />
              <span className="text-[var(--text-secondary)]">
                Updated {formatDate(detailPool.updatedAt, settings.dateFormat)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-subtle)] p-3.5">
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Type</div>
                <div className="font-semibold">{detailPool.typeLabel}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Volume</div>
                <div className="font-semibold">
                  {detailPool.volumeValue.toLocaleString('en-IN')} {detailPool.volumeUnit}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Access Slot</div>
                <div className="font-semibold">{detailPool.accessSlot}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Dimensions</div>
                <div className="font-semibold">{detailPool.dimensionsLabel || '—'}</div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Linked Contracts ({detailContracts.length})
              </h4>
              {detailContracts.length === 0 ? (
                <p className="text-[var(--text-secondary)]">No contracts linked yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailContracts.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <div>
                        <div className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                          {c.refCode} · {c.packageName}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {c.serviceFrequency} · Renew {formatDate(c.renewalDate)}
                        </div>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Equipment Registry ({detailEquipment.length})
              </h4>
              {detailEquipment.length === 0 ? (
                <p className="text-[var(--text-secondary)]">No equipment assets linked yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailEquipment.map((eq) => (
                    <div key={eq.id} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <div>
                        <div className="font-mono font-semibold">{eq.equipmentIdLabel}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{eq.modelLabel}</div>
                      </div>
                      <StatusBadge status={eq.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent Water Reading Logs ({detailReadings.length})
              </h4>
              {detailReadings.length === 0 ? (
                <p className="text-[var(--text-secondary)]">No readings recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailReadings.slice(0, 5).map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <div>
                        <div className="font-semibold">
                          {r.parameterLabel}: {r.enteredValue} {r.unit}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Band {r.bandMin}–{r.bandMax} · {formatDate(r.recordedAt)}
                        </div>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
