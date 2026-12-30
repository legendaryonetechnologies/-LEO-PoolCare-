import React, { useRef, useState } from 'react';
import { Save, Download, Upload, RotateCcw, ShieldCheck, Building2 } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { poolCareRepository } from '@/lib/repository';
import { downloadJsonFile } from '@/lib/export';
import { ROLE_DEFINITIONS } from '@/lib/permissions';
import {
  Button,
  Card,
  Field,
  LogoMark,
  PageHeader,
  inputCls,
} from '@/components/ui/Primitives';

export function SettingsPage() {
  const store = usePoolCareStore();
  const { settings, branches } = store;
  const fileRef = useRef<HTMLInputElement>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [gstin, setGstin] = useState(settings.gstinDemoPlaceholder);
  const [taxLabel, setTaxLabel] = useState(settings.defaultTaxLabel);
  const [taxRate, setTaxRate] = useState(String(settings.defaultTaxRatePercent));
  const [footerNote, setFooterNote] = useState(settings.invoiceFooterNote);
  const [workingHours, setWorkingHours] = useState(settings.workingHoursLabel);

  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [restoreErrors, setRestoreErrors] = useState<string[]>([]);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    store.updateSettings({
      companyName: companyName.trim(),
      gstinDemoPlaceholder: gstin.trim(),
      defaultTaxLabel: taxLabel.trim(),
      defaultTaxRatePercent: Number(taxRate) || 0,
      invoiceFooterNote: footerNote.trim(),
      workingHoursLabel: workingHours.trim(),
    });
  }

  function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    const res = store.addBranch({
      code: branchCode.trim().toUpperCase(),
      name: branchName.trim(),
      city: branchCity.trim() || 'City Label',
      region: 'Tamil Nadu',
      addressLabel: 'Demo Address Placeholder',
      contactAlias: 'Branch Lead (Demo)',
      phonePlaceholder: '+91-90000-00000',
      workingHours: '08:00–18:00',
      active: true,
    });
    if (res.ok) {
      setBranchCode('');
      setBranchName('');
      setBranchCity('');
      store.pushToast({ tone: 'success', title: `Branch ${res.refCode} added` });
    } else {
      store.pushToast({ tone: 'error', title: 'Branch error', description: res.error });
    }
  }

  function handleBackup() {
    const json = poolCareRepository.exportBackup(store);
    downloadJsonFile(`leo-poolcare-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
    store.pushToast({ tone: 'success', title: 'JSON backup downloaded' });
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreErrors([]);
    const text = await file.text();
    const res = store.restoreFromJson(text);
    if (!res.ok) {
      setRestoreErrors(res.errors);
      store.pushToast({ tone: 'error', title: 'Backup validation failed', description: 'Existing data was kept intact.' });
    }
    e.target.value = '';
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Data Governance"
        subtitle="Brand profile, printable invoice defaults, branch configuration, demo permissions matrix, backup/restore and reset."
      />

      {/* Company & Billing Settings */}
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-3">
            <LogoMark size="md" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Company Profile & Printable Defaults
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Updates reflect immediately on printable demo invoices. Powered by Legendary One.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Company Name" required>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="GSTIN Demo Placeholder">
              <input value={gstin} onChange={(e) => setGstin(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Working Hours Label">
              <input value={workingHours} onChange={(e) => setWorkingHours(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Default Tax Label">
              <input value={taxLabel} onChange={(e) => setTaxLabel(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Default Tax Rate (%)">
              <input type="number" step="any" min="0" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Currency">
              <input value="INR (₹)" disabled className={`${inputCls} opacity-70`} />
            </Field>
          </div>
          <Field label="Printable Invoice Footer Disclaimer">
            <textarea rows={2} value={footerNote} onChange={(e) => setFooterNote(e.target.value)} className={inputCls} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm">
              <Save className="h-3.5 w-3.5" />
              Save Settings
            </Button>
          </div>
        </form>
      </Card>

      {/* Branches */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-sky-700 dark:text-sky-400" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Branch Configuration ({branches.length})
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {branches.map((b) => (
            <div key={b.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
              <div className="font-mono font-bold text-sky-700 dark:text-sky-400">{b.code}</div>
              <div className="font-semibold text-[var(--text-primary)]">{b.name}</div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {b.city}, {b.region} · {b.workingHours}
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={handleAddBranch} className="grid grid-cols-1 gap-2 sm:grid-cols-4 pt-2">
          <input value={branchCode} onChange={(e) => setBranchCode(e.target.value)} required placeholder="Code (e.g. TRZ-01)" className={`${inputCls} text-xs`} />
          <input value={branchName} onChange={(e) => setBranchName(e.target.value)} required placeholder="Branch Name" className={`${inputCls} text-xs`} />
          <input value={branchCity} onChange={(e) => setBranchCity(e.target.value)} required placeholder="City" className={`${inputCls} text-xs`} />
          <Button type="submit" size="sm" variant="secondary">Add Branch</Button>
        </form>
      </Card>

      {/* Backup / Restore / Reset */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-sky-700 dark:text-sky-400" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Local Backup, Restore & Reset
          </h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          All application data is persisted in browser <code>localStorage</code> with schema versioning.
          This is a frontend-only demonstration and is not production-grade security.
        </p>

        {restoreErrors.length > 0 && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <div className="font-bold">Restore aborted — validation errors:</div>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {restoreErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <Button size="sm" variant="outline" onClick={handleBackup}>
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Restore JSON Backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (window.confirm('Reset all local edits and restore the initial synthetic demo dataset?')) {
                store.resetDemoData();
              }
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </Button>
        </div>
      </Card>

      {/* Demo Roles & Permissions Matrix */}
      <Card className="p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Demo Roles & Permissions Matrix
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Demo roles — not secure authentication. Switch active role in the top header.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Group</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2">Billing</th>
                <th className="px-3 py-2">Settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {ROLE_DEFINITIONS.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-semibold">{r.label}</td>
                  <td className="px-3 py-2 text-[var(--text-secondary)]">{r.baseGroup}</td>
                  <td className="px-3 py-2 text-[var(--text-secondary)]">{r.description}</td>
                  <td className="px-3 py-2 font-mono text-[10px]">
                    {r.permissions.billing.length > 0 ? r.permissions.billing.join(', ') : 'None'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px]">
                    {r.permissions.settings.length > 0 ? r.permissions.settings.join(', ') : 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
