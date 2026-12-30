import React, { useMemo, useState } from 'react';
import { Plus, Package, ArrowLeftRight, Download } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV } from '@/lib/export';
import { formatDate, formatDateTime, formatINR, todayISO } from '@/lib/utils';
import type { SupplyMovement } from '@/types/domain';
import {
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

export function SuppliesPage() {
  const store = usePoolCareStore();
  const { settings, branches } = store;
  const canCreate = canAccess(settings.activeRoleId, 'supplies', 'create');

  const scopedSupplies = useMemo(
    () => filterByBranch(store.supplies, settings.activeBranchId).filter((s) => !s.archived),
    [store.supplies, settings.activeBranchId]
  );
  const scopedMovements = useMemo(
    () => filterByBranch(store.supplyMovements, settings.activeBranchId),
    [store.supplyMovements, settings.activeBranchId]
  );
  const scopedVisits = useMemo(
    () => filterByBranch(store.visits, settings.activeBranchId),
    [store.visits, settings.activeBranchId]
  );

  const [tab, setTab] = useState<'ledger' | 'movements'>('ledger');
  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  // SKU Form
  const [sBranch, setSBranch] = useState(settings.activeBranchId !== 'ALL' ? settings.activeBranchId : branches[0]?.id ?? '');
  const [sSku, setSSku] = useState('');
  const [sName, setSName] = useState('');
  const [sCategory, setSCategory] = useState('Testing Consumable');
  const [sBatch, setSBatch] = useState('BATCH-26F');
  const [sQty, setSQty] = useState('20');
  const [sUnit, setSUnit] = useState('units');
  const [sReorder, setSReorder] = useState('8');
  const [sExpiry, setSExpiry] = useState(() => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + 6);
    return dt.toISOString().slice(0, 10);
  });
  const [sCost, setSCost] = useState('350');

  // Movement Form
  const [mSupplyId, setMSupplyId] = useState(scopedSupplies[0]?.id ?? '');
  const [mType, setMType] = useState<SupplyMovement['movementType']>('Issued to Visit');
  const [mIssued, setMIssued] = useState('1');
  const [mReturned, setMReturned] = useState('0');
  const [mVisitId, setMVisitId] = useState('');
  const [mChecklist, setMChecklist] = useState('Issued & Logged');
  const [mNotes, setMNotes] = useState('');

  function handleAddSku(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const res = store.createSupplyItem({
      branchId: sBranch,
      sku: sSku.trim().toUpperCase(),
      name: sName.trim(),
      category: sCategory,
      batch: sBatch.trim(),
      stockQty: Number(sQty),
      unit: sUnit.trim(),
      reorderLevel: Number(sReorder),
      expiryDate: sExpiry,
      unitCost: Number(sCost),
      notes: 'Record-only demo supply item. No chemical mixing or handling advice.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to add SKU.');
      return;
    }
    setSkuModalOpen(false);
    setSSku('');
    setSName('');
  }

  function handleRecordMovement(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const res = store.recordSupplyMovement({
      supplyItemId: mSupplyId,
      movementType: mType,
      issuedQty: Number(mIssued),
      returnedQty: Number(mReturned),
      visitId: mVisitId || undefined,
      checklistResult: mChecklist,
      notes: mNotes.trim(),
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Movement blocked.');
      return;
    }
    setMovModalOpen(false);
    setMNotes('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Supplies & Visit Records"
        subtitle="Record-only SKU & batch inventory ledger linked to visits. Negative stock is blocked. No chemical mixing or handling guidance."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportRowsToCSV(
                  'leo-poolcare-supplies.csv',
                  scopedSupplies.map((s) => ({
                    Ref: s.refCode,
                    SKU: s.sku,
                    Name: s.name,
                    Batch: s.batch,
                    Stock: `${s.stockQty} ${s.unit}`,
                    Expiry: s.expiryDate,
                    UnitCostINR: s.unitCost,
                    Status: s.status,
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
                    setMSupplyId(scopedSupplies[0]?.id ?? '');
                    setMovModalOpen(true);
                  }}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Issue / Return
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setFormError('');
                    setSkuModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Supply SKU
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button
          onClick={() => setTab('ledger')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'ledger' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          SKU Stock Ledger ({scopedSupplies.length})
        </button>
        <button
          onClick={() => setTab('movements')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'movements' ? 'bg-sky-700 text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Visit Movements ({scopedMovements.length})
        </button>
      </div>

      {tab === 'ledger' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Reorder</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Unit Cost</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scopedSupplies.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {s.sku}
                    </td>
                    <td className="px-4 py-3 font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{s.category}</td>
                    <td className="px-4 py-3 font-mono">{s.batch}</td>
                    <td className="px-4 py-3 font-bold">
                      {s.stockQty} {s.unit}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{s.reorderLevel}</td>
                    <td className="px-4 py-3">{formatDate(s.expiryDate)}</td>
                    <td className="px-4 py-3">{formatINR(s.unitCost)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">SKU / Batch</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Returned</th>
                  <th className="px-4 py-3">Net Δ</th>
                  <th className="px-4 py-3">Visit</th>
                  <th className="px-4 py-3">Checklist</th>
                  <th className="px-4 py-3">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scopedMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {m.refCode}
                    </td>
                    <td className="px-4 py-3">{m.movementType}</td>
                    <td className="px-4 py-3 font-mono">
                      {m.sku} <span className="text-[var(--text-secondary)]">({m.batch})</span>
                    </td>
                    <td className="px-4 py-3">{m.issuedQty}</td>
                    <td className="px-4 py-3">{m.returnedQty}</td>
                    <td
                      className={`px-4 py-3 font-bold ${
                        m.netDelta < 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {m.netDelta >= 0 ? `+${m.netDelta}` : m.netDelta}
                    </td>
                    <td className="px-4 py-3 font-mono">{m.visitRef ?? '—'}</td>
                    <td className="px-4 py-3">{m.checklistResult}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDateTime(m.recordedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add SKU Modal */}
      <Modal open={skuModalOpen} onClose={() => setSkuModalOpen(false)} title="Add Supply SKU (Record-Only)" size="md">
        <form onSubmit={handleAddSku} className="space-y-3">
          {formError && <p className="text-xs text-rose-600">{formError}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Branch" required>
              <select value={sBranch} onChange={(e) => setSBranch(e.target.value)} className={inputCls}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
            <Field label="SKU" required>
              <input value={sSku} onChange={(e) => setSSku(e.target.value)} required placeholder="SKU-NEW-109" className={inputCls} />
            </Field>
          </div>
          <Field label="Item Name" required>
            <input value={sName} onChange={(e) => setSName(e.target.value)} required placeholder="Sample Bottle Pack (Demo)" className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <select value={sCategory} onChange={(e) => setSCategory(e.target.value)} className={inputCls}>
                <option>Testing Consumable</option>
                <option>Cleaning Tool</option>
                <option>Filter Spare</option>
                <option>Stationery</option>
              </select>
            </Field>
            <Field label="Batch" required>
              <input value={sBatch} onChange={(e) => setSBatch(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Opening Stock" required>
              <input type="number" min="0" value={sQty} onChange={(e) => setSQty(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Unit" required>
              <input value={sUnit} onChange={(e) => setSUnit(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Reorder Level" required>
              <input type="number" min="0" value={sReorder} onChange={(e) => setSReorder(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Expiry Date" required>
              <input type="date" value={sExpiry} min={todayISO()} onChange={(e) => setSExpiry(e.target.value)} required className={inputCls} />
            </Field>
          </div>
          <Field label="Unit Cost (INR)" required>
            <input type="number" min="0" value={sCost} onChange={(e) => setSCost(e.target.value)} required className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSkuModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add SKU</Button>
          </div>
        </form>
      </Modal>

      {/* Issue / Return Movement Modal */}
      <Modal
        open={movModalOpen}
        onClose={() => setMovModalOpen(false)}
        title="Record Supply Issue / Return"
        subtitle="Negative inventory balances are automatically blocked."
        size="md"
      >
        <form onSubmit={handleRecordMovement} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <Field label="Supply SKU" required>
            <select value={mSupplyId} onChange={(e) => setMSupplyId(e.target.value)} className={inputCls}>
              {scopedSupplies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sku} · {s.name} (Stock: {s.stockQty} {s.unit})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Movement Type" required>
              <select value={mType} onChange={(e) => setMType(e.target.value as SupplyMovement['movementType'])} className={inputCls}>
                <option value="Issued to Visit">Issued to Visit</option>
                <option value="Returned from Visit">Returned from Visit</option>
                <option value="Receipt">Receipt</option>
                <option value="Adjustment">Adjustment</option>
              </select>
            </Field>
            <Field label="Associated Visit (Optional)">
              <select value={mVisitId} onChange={(e) => setMVisitId(e.target.value)} className={inputCls}>
                <option value="">None</option>
                {scopedVisits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.refCode} · {v.poolRef} ({v.scheduledDate})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Issued Qty" required>
              <input type="number" min="0" value={mIssued} onChange={(e) => setMIssued(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Returned / Received Qty" required>
              <input type="number" min="0" value={mReturned} onChange={(e) => setMReturned(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Field label="Checklist Result" required>
            <input value={mChecklist} onChange={(e) => setMChecklist(e.target.value)} required className={inputCls} />
          </Field>
          <Field label="Notes">
            <textarea rows={2} value={mNotes} onChange={(e) => setMNotes(e.target.value)} className={inputCls} placeholder="Optional demo log note..." />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMovModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Movement</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
