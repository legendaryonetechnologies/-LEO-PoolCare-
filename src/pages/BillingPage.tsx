import React, { useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Printer,
  IndianRupee,
  Ban,
  Eye,
  Trash2,
} from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { calculateInvoiceTotals, filterByBranch } from '@/lib/calculations';
import { canAccess } from '@/lib/permissions';
import { exportRowsToCSV, exportRowsToExcel } from '@/lib/export';
import { formatDate, formatINR, todayISO } from '@/lib/utils';
import type { InvoiceLineItem, InvoiceRecord, PaymentRecord } from '@/types/domain';
import {
  Button,
  Card,
  Field,
  LogoMark,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

export function BillingPage() {
  const store = usePoolCareStore();
  const { settings } = store;
  const canCreate = canAccess(settings.activeRoleId, 'billing', 'create');
  const canApprove = canAccess(settings.activeRoleId, 'billing', 'approve');

  const scopedContracts = useMemo(
    () => filterByBranch(store.contracts, settings.activeBranchId).filter((c) => !c.archived),
    [store.contracts, settings.activeBranchId]
  );
  const scopedInvoices = useMemo(
    () => filterByBranch(store.invoices, settings.activeBranchId).filter((i) => !i.archived),
    [store.invoices, settings.activeBranchId]
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [printInvoice, setPrintInvoice] = useState<InvoiceRecord | null>(null);
  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<InvoiceRecord | null>(null);
  const [formError, setFormError] = useState('');

  // Create invoice state
  const [iContractId, setIContractId] = useState(scopedContracts[0]?.id ?? '');
  const [iPeriod, setIPeriod] = useState('Next Billing Cycle (Demo)');
  const [iVisits, setIVisits] = useState('8');
  const [iDiscount, setIDiscount] = useState('0');
  const [iTaxRate, setITaxRate] = useState(String(settings.defaultTaxRatePercent));
  const [iDeposit, setIDeposit] = useState('0');
  const [iDueDate, setIDueDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 15);
    return dt.toISOString().slice(0, 10);
  });
  const [iPostNow, setIPostNow] = useState(true);
  const [iLines, setILines] = useState<InvoiceLineItem[]>([
    {
      id: 'li-init',
      description: 'Monthly Subscription Care (Demo)',
      qty: 1,
      rate: 14000,
      amount: 14000,
      kind: 'subscription',
    },
  ]);

  // Payment state
  const [pAmount, setPAmount] = useState('');
  const [pDate, setPDate] = useState(todayISO());
  const [pMode, setPMode] = useState<PaymentRecord['mode']>('UPI (Demo)');
  const [pRef, setPRef] = useState('UPI-DEMO-0001');
  const [voidReason, setVoidReason] = useState('');

  const previewTotals = useMemo(
    () =>
      calculateInvoiceTotals({
        lineItems: iLines,
        discountAmount: Number(iDiscount) || 0,
        taxRatePercent: Number(iTaxRate) || 0,
        depositAmount: Number(iDeposit) || 0,
      }),
    [iLines, iDiscount, iTaxRate, iDeposit]
  );

  function openCreateModal() {
    setFormError('');
    const first = scopedContracts[0];
    setIContractId(first?.id ?? '');
    if (first) {
      setILines([
        {
          id: `li-${Date.now()}`,
          description: `${first.packageName} — Monthly Subscription`,
          qty: 1,
          rate: first.monthlyFee,
          amount: first.monthlyFee,
          kind: 'subscription',
        },
      ]);
    }
    setITaxRate(String(settings.defaultTaxRatePercent));
    setCreateOpen(true);
  }

  function handleContractSelect(id: string) {
    setIContractId(id);
    const c = scopedContracts.find((x) => x.id === id);
    if (c) {
      setILines([
        {
          id: `li-${Date.now()}`,
          description: `${c.packageName} — Monthly Subscription`,
          qty: 1,
          rate: c.monthlyFee,
          amount: c.monthlyFee,
          kind: 'subscription',
        },
      ]);
    }
  }

  function addExtraLine() {
    setILines((prev) => [
      ...prev,
      {
        id: `li-${Date.now()}-${prev.length}`,
        description: 'Extra Visit / Supply Charge (Demo)',
        qty: 1,
        rate: 500,
        amount: 500,
        kind: 'extra',
      },
    ]);
  }

  function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const res = store.createInvoice({
      contractId: iContractId,
      periodLabel: iPeriod.trim(),
      visitsCount: Number(iVisits) || 0,
      lineItems: iLines,
      discountAmount: Number(iDiscount) || 0,
      taxRatePercent: Number(iTaxRate) || 0,
      depositAmount: Number(iDeposit) || 0,
      dueDate: iDueDate,
      notes: settings.invoiceFooterNote,
      postImmediately: iPostNow,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create invoice.');
      return;
    }
    setCreateOpen(false);
  }

  function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    setFormError('');
    const res = store.recordPayment({
      invoiceId: payInvoice.id,
      amount: Number(pAmount),
      date: pDate,
      mode: pMode,
      referencePlaceholder: pRef.trim(),
      note: 'Recorded locally in demo.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Payment rejected.');
      return;
    }
    setPayInvoice(null);
  }

  function handleVoid(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setFormError('');
    const res = store.voidInvoice(voidTarget.id, voidReason);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not void invoice.');
      return;
    }
    setVoidTarget(null);
    setVoidReason('');
  }

  const totalBilled = scopedInvoices
    .filter((i) => i.status !== 'Void / Reversed')
    .reduce((s, i) => s + i.totalAmount, 0);
  const totalPaid = scopedInvoices
    .filter((i) => i.status !== 'Void / Reversed')
    .reduce((s, i) => s + i.paidAmount, 0);
  const totalDue = scopedInvoices
    .filter((i) => i.status !== 'Void / Reversed')
    .reduce((s, i) => s + i.outstandingAmount, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Renewals"
        subtitle="Monthly subscriptions, extra charges, GST-style demo tax breakdown, local payment posting and printable demo invoices. No real payment gateway or tax filing."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportRowsToCSV(
                  'leo-poolcare-invoices.csv',
                  scopedInvoices.map((i) => ({
                    Invoice: i.refCode,
                    Contract: i.contractRef,
                    Customer: i.customerName,
                    Period: i.periodLabel,
                    Subtotal: i.subtotal,
                    Tax: i.taxAmount,
                    Total: i.totalAmount,
                    Paid: i.paidAmount,
                    Outstanding: i.outstandingAmount,
                    Status: i.status,
                    RenewalDate: i.renewalDate,
                  }))
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportRowsToExcel(
                  'leo-poolcare-invoices.xlsx',
                  'Invoices',
                  scopedInvoices.map((i) => ({
                    Invoice: i.refCode,
                    Contract: i.contractRef,
                    Customer: i.customerName,
                    Period: i.periodLabel,
                    Total: i.totalAmount,
                    Paid: i.paidAmount,
                    Outstanding: i.outstandingAmount,
                    Status: i.status,
                  }))
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            {canCreate && (
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                New Demo Invoice
              </Button>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Total Billed (Demo)</div>
          <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{formatINR(totalBilled)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Total Recorded Paid</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">{formatINR(totalPaid)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Outstanding Balance</div>
          <div className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-400">{formatINR(totalDue)}</div>
        </Card>
      </div>

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Contract / Pool</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Visits</th>
                <th className="px-4 py-3">Total (INR)</th>
                <th className="px-4 py-3">Paid</th>
                <th className="px-4 py-3">Outstanding</th>
                <th className="px-4 py-3">Renewal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {scopedInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-mono font-semibold text-sky-700 dark:text-sky-400">
                    {inv.refCode}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {inv.contractRef} · {inv.poolRef}
                  </td>
                  <td className="px-4 py-3 font-medium">{inv.customerName}</td>
                  <td className="px-4 py-3">{inv.visitsCount}</td>
                  <td className="px-4 py-3 font-semibold">{formatINR(inv.totalAmount)}</td>
                  <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400">
                    {formatINR(inv.paidAmount)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-rose-600 dark:text-rose-400">
                    {formatINR(inv.outstandingAmount)}
                  </td>
                  <td className="px-4 py-3">{formatDate(inv.renewalDate)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      onClick={() => setPrintInvoice(inv)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    {canCreate && inv.outstandingAmount > 0 && inv.status !== 'Void / Reversed' && (
                      <button
                        onClick={() => {
                          setFormError('');
                          setPayInvoice(inv);
                          setPAmount(String(inv.outstandingAmount));
                        }}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <IndianRupee className="h-3.5 w-3.5" />
                        Pay
                      </button>
                    )}
                    {canApprove && inv.status !== 'Void / Reversed' && (
                      <button
                        onClick={() => {
                          setFormError('');
                          setVoidTarget(inv);
                        }}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Void
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Demo Invoice"
        subtitle="Synthetic billing document with user-entered GST-style tax placeholder. Duplicate period posting is blocked."
        size="xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Contract" required>
              <select value={iContractId} onChange={(e) => handleContractSelect(e.target.value)} className={inputCls}>
                {scopedContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.refCode} · {c.poolRef} ({formatINR(c.monthlyFee)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Billing Period Label" required>
              <input value={iPeriod} onChange={(e) => setIPeriod(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="Due Date" required>
              <input type="date" value={iDueDate} onChange={(e) => setIDueDate(e.target.value)} required className={inputCls} />
            </Field>
          </div>

          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Line Items</span>
              <Button type="button" size="sm" variant="secondary" onClick={addExtraLine}>
                <Plus className="h-3.5 w-3.5" /> Add Extra Line
              </Button>
            </div>
            {iLines.map((line, idx) => (
              <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={line.description}
                  onChange={(e) => {
                    const copy = [...iLines];
                    copy[idx] = { ...line, description: e.target.value };
                    setILines(copy);
                  }}
                  className={`${inputCls} col-span-6 text-xs`}
                  placeholder="Description"
                />
                <input
                  type="number"
                  min="1"
                  value={line.qty}
                  onChange={(e) => {
                    const qty = Number(e.target.value);
                    const copy = [...iLines];
                    copy[idx] = { ...line, qty, amount: qty * line.rate };
                    setILines(copy);
                  }}
                  className={`${inputCls} col-span-2 text-xs`}
                />
                <input
                  type="number"
                  min="0"
                  value={line.rate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    const copy = [...iLines];
                    copy[idx] = { ...line, rate, amount: line.qty * rate };
                    setILines(copy);
                  }}
                  className={`${inputCls} col-span-3 text-xs`}
                />
                <button
                  type="button"
                  onClick={() => setILines((prev) => prev.filter((_, i) => i !== idx))}
                  disabled={iLines.length === 1}
                  className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Visits Count">
              <input type="number" min="0" value={iVisits} onChange={(e) => setIVisits(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Discount (INR)">
              <input type="number" min="0" value={iDiscount} onChange={(e) => setIDiscount(e.target.value)} className={inputCls} />
            </Field>
            <Field label={`${settings.defaultTaxLabel} (%)`}>
              <input type="number" min="0" step="any" value={iTaxRate} onChange={(e) => setITaxRate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Deposit (Tracked Sep.)">
              <input type="number" min="0" value={iDeposit} onChange={(e) => setIDeposit(e.target.value)} className={inputCls} />
            </Field>
          </div>

          <div className="flex flex-col gap-2 rounded-xl bg-[var(--bg-subtle)] p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" checked={iPostNow} onChange={(e) => setIPostNow(e.target.checked)} />
              Post invoice immediately
            </label>
            <div className="flex flex-wrap gap-4 font-semibold">
              <span>Subtotal: {formatINR(previewTotals.subtotal)}</span>
              <span>Tax: {formatINR(previewTotals.taxAmount)}</span>
              <span className="text-sky-700 dark:text-sky-400">
                Total: {formatINR(previewTotals.totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Generate Demo Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title={payInvoice ? `Record Local Payment · ${payInvoice.refCode}` : ''}
        subtitle="Demo payment entry only — no live payment gateway."
        size="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          {formError && <p className="text-xs text-rose-600">{formError}</p>}
          {payInvoice && (
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs">
              Outstanding Balance: <strong>{formatINR(payInvoice.outstandingAmount)}</strong>
            </div>
          )}
          <Field label="Amount (INR)" required>
            <input type="number" step="0.01" min="1" value={pAmount} onChange={(e) => setPAmount(e.target.value)} required className={inputCls} />
          </Field>
          <Field label="Date" required>
            <input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} required className={inputCls} />
          </Field>
          <Field label="Payment Mode (Demo)" required>
            <select value={pMode} onChange={(e) => setPMode(e.target.value as PaymentRecord['mode'])} className={inputCls}>
              <option>UPI (Demo)</option>
              <option>Bank Transfer (Demo)</option>
              <option>Cash (Demo)</option>
              <option>Cheque (Demo)</option>
            </select>
          </Field>
          <Field label="Reference Placeholder">
            <input value={pRef} onChange={(e) => setPRef(e.target.value)} className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPayInvoice(null)}>Cancel</Button>
            <Button type="submit" size="sm">Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Void Invoice Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `Void / Reverse ${voidTarget.refCode}` : ''}
        subtitle="Preserves audit history without destructive deletion."
        size="sm"
      >
        <form onSubmit={handleVoid} className="space-y-3">
          {formError && <p className="text-xs text-rose-600">{formError}</p>}
          <Field label="Reversal Reason" required>
            <textarea rows={3} required value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="State reason for reversing this demo invoice..." className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setVoidTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" size="sm">Confirm Void</Button>
          </div>
        </form>
      </Modal>

      {/* Printable Demo Invoice Preview Modal */}
      <Modal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        title={printInvoice ? `Printable Demo Invoice · ${printInvoice.refCode}` : ''}
        subtitle="Synthetic demonstration document — not a valid tax invoice."
        size="xl"
      >
        {printInvoice && (
          <div className="space-y-5 print-surface">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-3">
                <LogoMark size="lg" />
                <div>
                  <div className="text-base font-bold text-[var(--text-primary)]">{settings.companyName}</div>
                  <div className="text-xs text-[var(--text-secondary)]">GSTIN (Demo): {settings.gstinDemoPlaceholder}</div>
                  <div className="text-[11px] text-sky-700 font-medium">Powered by Legendary One</div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                  Demo Invoice
                </div>
                <div className="mt-1 font-mono text-base font-bold">{printInvoice.refCode}</div>
                <div className="text-[var(--text-secondary)]">Issued: {formatDate(printInvoice.issueDate)}</div>
                <div className="text-[var(--text-secondary)]">Due: {formatDate(printInvoice.dueDate)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">Billed To (Demo Alias)</div>
                <div className="mt-1 text-sm font-semibold">{printInvoice.customerName}</div>
                {printInvoice.customerGstinPlaceholder && (
                  <div className="text-[var(--text-secondary)]">GSTIN Placeholder: {printInvoice.customerGstinPlaceholder}</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">Service Scope</div>
                <div className="mt-1 font-mono">Contract: {printInvoice.contractRef}</div>
                <div className="font-mono">Pool: {printInvoice.poolRef} · {printInvoice.visitsCount} visits</div>
                <div className="text-[var(--text-secondary)]">Period: {printInvoice.periodLabel}</div>
              </div>
            </div>

            <table className="w-full text-left text-xs border border-[var(--border-subtle)] rounded-lg overflow-hidden">
              <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase">
                <tr>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {printInvoice.lineItems.map((li) => (
                  <tr key={li.id}>
                    <td className="px-3 py-2">{li.description}</td>
                    <td className="px-3 py-2 text-right">{li.qty}</td>
                    <td className="px-3 py-2 text-right">{formatINR(li.rate)}</td>
                    <td className="px-3 py-2 text-right font-medium">{formatINR(li.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto w-72 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span>{formatINR(printInvoice.subtotal)}</span>
              </div>
              {printInvoice.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatINR(printInvoice.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">
                  {printInvoice.taxLabel} ({printInvoice.taxRatePercent}%)
                </span>
                <span>{formatINR(printInvoice.taxAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5 text-sm font-bold">
                <span>Total (INR)</span>
                <span>{formatINR(printInvoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Recorded Paid</span>
                <span>{formatINR(printInvoice.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-semibold text-rose-600">
                <span>Outstanding</span>
                <span>{formatINR(printInvoice.outstandingAmount)}</span>
              </div>
              {printInvoice.depositAmount > 0 && (
                <div className="flex justify-between pt-1 text-[11px] text-[var(--text-secondary)]">
                  <span>Deposit (Separate)</span>
                  <span>{formatINR(printInvoice.depositAmount)}</span>
                </div>
              )}
            </div>

            <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-[11px] text-[var(--text-secondary)]">
              {settings.invoiceFooterNote}
            </div>

            <div className="no-print flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPrintInvoice(null)}>Close</Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
