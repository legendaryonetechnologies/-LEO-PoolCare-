import React, { useMemo, useState } from 'react';
import { Plus, Wrench, KanbanSquare, List, Download } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV } from '@/lib/export';
import { formatDate } from '@/lib/utils';
import type { WorkOrder } from '@/types/domain';
import {
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

const COLUMNS: WorkOrder['status'][] = ['Open', 'Assigned', 'In Review', 'Completed'];

export function EquipmentPage() {
  const store = usePoolCareStore();
  const { settings, staff } = store;
  const canCreate = canAccess(settings.activeRoleId, 'equipment', 'create');
  const canEdit = canAccess(settings.activeRoleId, 'equipment', 'edit');

  const [tab, setTab] = useState<'kanban' | 'assets'>('kanban');
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const scopedPools = useMemo(
    () => filterByBranch(store.pools, settings.activeBranchId).filter((p) => !p.archived),
    [store.pools, settings.activeBranchId]
  );
  const scopedEquipment = useMemo(
    () => filterByBranch(store.equipment, settings.activeBranchId).filter((e) => !e.archived),
    [store.equipment, settings.activeBranchId]
  );
  const scopedTickets = useMemo(
    () => filterByBranch(store.workOrders, settings.activeBranchId).filter((w) => !w.archived),
    [store.workOrders, settings.activeBranchId]
  );

  // Asset form
  const [aPoolId, setAPoolId] = useState(scopedPools[0]?.id ?? '');
  const [aLabel, setALabel] = useState('');
  const [aModel, setAModel] = useState('');
  const [aCategory, setACategory] = useState('Circulation Pump');
  const [aSerial, setASerial] = useState('');

  // Ticket form
  const [tAssetId, setTAssetId] = useState(scopedEquipment[0]?.id ?? '');
  const [tIssue, setTIssue] = useState('');
  const [tTechId, setTTechId] = useState(staff.find((s) => s.roleId === 'technician')?.id ?? staff[0]?.id ?? '');
  const [tPriority, setTPriority] = useState<WorkOrder['priority']>('Normal');
  const [tObs, setTObs] = useState('');

  function handleCreateAsset(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const pool = store.pools.find((p) => p.id === aPoolId);
    if (!pool) {
      setFormError('Select a pool.');
      return;
    }
    const res = store.createEquipment({
      branchId: pool.branchId,
      poolId: pool.id,
      equipmentIdLabel: aLabel.trim(),
      modelLabel: aModel.trim(),
      categoryLabel: aCategory,
      serialPlaceholder: aSerial.trim() || 'SN-DEMO-0000',
      installedDateLabel: 'Demo Entry',
      status: 'Logged Active',
      notes: 'Administrative record only — no live control.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to add asset.');
      return;
    }
    setAssetModalOpen(false);
    setALabel('');
    setAModel('');
    setASerial('');
  }

  function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const asset = store.equipment.find((eq) => eq.id === tAssetId);
    if (!asset) {
      setFormError('Select an equipment asset.');
      return;
    }
    const res = store.createWorkOrder({
      branchId: asset.branchId,
      poolId: asset.poolId,
      equipmentAssetId: asset.id,
      reportedIssue: tIssue.trim(),
      technicianId: tTechId,
      status: 'Open',
      priority: tPriority,
      observation: tObs.trim() || 'Reported observation — no repair instructions.',
      completionNote: '',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to create work order.');
      return;
    }
    setTicketModalOpen(false);
    setTIssue('');
    setTObs('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Equipment & Work Orders"
        subtitle="Administrative service history and reviewed tickets. No repair, wiring, installation, or operation instructions."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportRowsToCSV(
                  'leo-poolcare-workorders.csv',
                  scopedTickets.map((w) => ({
                    Ref: w.refCode,
                    Pool: w.poolRef,
                    Equipment: w.equipmentIdLabel,
                    Model: w.modelLabel,
                    Issue: w.reportedIssue,
                    Technician: w.technicianName,
                    Priority: w.priority,
                    Status: w.status,
                    Updated: formatDate(w.updatedAt),
                  }))
                )
              }
            >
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
                    setAPoolId(scopedPools[0]?.id ?? '');
                    setAssetModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Asset
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setFormError('');
                    setTAssetId(scopedEquipment[0]?.id ?? '');
                    setTicketModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Work Order
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button
          onClick={() => setTab('kanban')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'kanban' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <KanbanSquare className="h-3.5 w-3.5" />
          Ticket Board ({scopedTickets.length})
        </button>
        <button
          onClick={() => setTab('assets')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'assets' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <List className="h-3.5 w-3.5" />
          Equipment Registry ({scopedEquipment.length})
        </button>
      </div>

      {tab === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTickets = scopedTickets.filter((w) => w.status === col);
            return (
              <Card key={col} className="flex flex-col p-3 bg-[var(--bg-subtle)]/40">
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={col} />
                    <span className="text-xs font-bold text-[var(--text-secondary)]">
                      {colTickets.length}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colTickets.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-[11px] text-[var(--text-secondary)]">
                      No tickets
                    </div>
                  ) : (
                    colTickets.map((wo) => (
                      <div
                        key={wo.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-sky-700 dark:text-sky-400">
                            {wo.refCode}
                          </span>
                          <StatusBadge status={wo.priority} className="text-[10px] px-2 py-0" />
                        </div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {wo.reportedIssue}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          <span className="font-mono font-medium">{wo.equipmentIdLabel}</span> · {wo.poolRef}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Tech: {wo.technicianName}
                        </div>
                        {canEdit && col !== 'Completed' && (
                          <div className="flex justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                            {col === 'Open' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => store.updateWorkOrderStatus(wo.id, 'Assigned')}
                              >
                                Assign
                              </Button>
                            )}
                            {col === 'Assigned' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => store.updateWorkOrderStatus(wo.id, 'In Review')}
                              >
                                Send to Review
                              </Button>
                            )}
                            {col === 'In Review' && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  store.updateWorkOrderStatus(
                                    wo.id,
                                    'Completed',
                                    'Reviewed & closed administratively (demo).'
                                  )
                                }
                              >
                                Complete
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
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
                  <th className="px-4 py-3">Equipment ID</th>
                  <th className="px-4 py-3">Pool</th>
                  <th className="px-4 py-3">Model Label</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Serial (Demo)</th>
                  <th className="px-4 py-3">Status (Demo)</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scopedEquipment.map((eq) => (
                  <tr key={eq.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {eq.refCode}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium">{eq.equipmentIdLabel}</td>
                    <td className="px-4 py-3 font-mono">{eq.poolRef}</td>
                    <td className="px-4 py-3">{eq.modelLabel}</td>
                    <td className="px-4 py-3">{eq.categoryLabel}</td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {eq.serialPlaceholder}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={eq.status} />
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDate(eq.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Asset Modal */}
      <Modal
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        title="Register Equipment Asset (Demo)"
        subtitle="Administrative equipment profile only."
        size="md"
      >
        <form onSubmit={handleCreateAsset} className="space-y-3">
          {formError && <p className="text-xs text-rose-600">{formError}</p>}
          <Field label="Pool" required>
            <select value={aPoolId} onChange={(e) => setAPoolId(e.target.value)} className={inputCls}>
              {scopedPools.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.refCode} · {p.poolIdLabel}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Equipment ID Label" required>
              <input value={aLabel} onChange={(e) => setALabel(e.target.value)} required placeholder="PMP-NEW-01" className={inputCls} />
            </Field>
            <Field label="Category" required>
              <select value={aCategory} onChange={(e) => setACategory(e.target.value)} className={inputCls}>
                <option>Circulation Pump</option>
                <option>Media Filter</option>
                <option>Cartridge Filter</option>
                <option>Underwater Light</option>
                <option>Gauge / Sensor Label</option>
              </select>
            </Field>
          </div>
          <Field label="Model Label" required>
            <input value={aModel} onChange={(e) => setAModel(e.target.value)} required placeholder="AquaFlow Demo 2HP" className={inputCls} />
          </Field>
          <Field label="Serial Placeholder">
            <input value={aSerial} onChange={(e) => setASerial(e.target.value)} placeholder="SN-DEMO-4001" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAssetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Asset</Button>
          </div>
        </form>
      </Modal>

      {/* New Work Order Modal */}
      <Modal
        open={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
        title="Open Work Order Ticket"
        subtitle="Administrative issue record only — no repair procedures stored."
        size="md"
      >
        <form onSubmit={handleCreateTicket} className="space-y-3">
          {formError && <p className="text-xs text-rose-600">{formError}</p>}
          <Field label="Equipment Asset" required>
            <select value={tAssetId} onChange={(e) => setTAssetId(e.target.value)} className={inputCls}>
              {scopedEquipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.equipmentIdLabel} ({eq.poolRef}) — {eq.modelLabel}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reported Issue" required>
            <input value={tIssue} onChange={(e) => setTIssue(e.target.value)} required placeholder="e.g. Unusual noise noted during walkthrough" className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Assigned Technician" required>
              <select value={tTechId} onChange={(e) => setTTechId(e.target.value)} className={inputCls}>
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority" required>
              <select value={tPriority} onChange={(e) => setTPriority(e.target.value as WorkOrder['priority'])} className={inputCls}>
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
              </select>
            </Field>
          </div>
          <Field label="Observation">
            <textarea rows={2} value={tObs} onChange={(e) => setTObs(e.target.value)} className={inputCls} placeholder="Reported observation notes..." />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTicketModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Wrench className="h-3.5 w-3.5" />
              Create Ticket
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
