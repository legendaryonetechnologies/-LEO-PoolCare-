import React, { useMemo, useState } from 'react';
import { MessageSquareText, Plus, Copy, CheckCircle2, Info } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { filterByBranch } from '@/lib/calculations';
import { formatDateTime } from '@/lib/utils';
import type { CommDraft } from '@/types/domain';
import {
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '@/components/ui/Primitives';

const EVENT_TYPES: CommDraft['eventType'][] = [
  'Visit Scheduled',
  'Overdue Alert',
  'Reading Exception',
  'Renewal Reminder',
  'Invoice Notice',
  'Follow-up',
];

export function CommunicationsPage() {
  const store = usePoolCareStore();
  const { settings, branches } = store;

  const scopedDrafts = useMemo(
    () => filterByBranch(store.commDrafts, settings.activeBranchId),
    [store.commDrafts, settings.activeBranchId]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [channel, setChannel] = useState<CommDraft['channel']>('WhatsApp Notification Demo');
  const [eventType, setEventType] = useState<CommDraft['eventType']>('Visit Scheduled');
  const [recipientAlias, setRecipientAlias] = useState('');
  const [relatedRef, setRelatedRef] = useState('');
  const [message, setMessage] = useState(settings.notificationTemplates['Visit Scheduled']);

  function applyTemplate(nextEvent: CommDraft['eventType']) {
    setEventType(nextEvent);
    const tpl = settings.notificationTemplates[nextEvent] ?? '';
    setMessage(
      tpl
        .replace('{{recipient}}', recipientAlias || 'Customer Alias')
        .replace('{{ref}}', relatedRef || 'REF-DEMO')
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const res = store.createCommDraft({
      branchId: settings.activeBranchId !== 'ALL' ? settings.activeBranchId : branches[0]?.id ?? 'br-chn',
      channel,
      eventType,
      recipientAlias: recipientAlias.trim(),
      relatedRef: relatedRef.trim() || undefined,
      message: message.trim(),
      status: 'Draft',
    });
    if (res.ok) {
      setModalOpen(false);
      setRecipientAlias('');
      setRelatedRef('');
    }
  }

  function copyText(text: string) {
    navigator.clipboard?.writeText(text);
    store.pushToast({ tone: 'info', title: 'Copied draft text to clipboard' });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Communications (Simulated Demo)"
        subtitle="Local notification drafts and WhatsApp notification demo previews. Zero external messages are ever transmitted."
        actions={
          <Button
            size="sm"
            onClick={() => {
              applyTemplate('Visit Scheduled');
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Demo Draft
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <strong>WhatsApp Notification Demo Notice:</strong> This module stores editable local drafts
          with fictional recipient aliases. It does not connect to WhatsApp, SMS, or email APIs, and
          never sends external notifications.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {scopedDrafts.map((draft) => (
          <Card key={draft.id} className="flex flex-col justify-between p-4 space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquareText className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                  <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-400">
                    {draft.refCode}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {draft.channel}
                  </span>
                </div>
                <StatusBadge status={draft.status} />
              </div>

              <div className="text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{draft.recipientAlias}</span>
                {draft.relatedRef && (
                  <span className="ml-2 font-mono text-[11px] text-[var(--text-secondary)]">
                    Ref: {draft.relatedRef}
                  </span>
                )}
              </div>

              <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                {draft.message}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px]">
              <span className="text-[var(--text-secondary)]">{formatDateTime(draft.updatedAt)}</span>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => copyText(draft.message)}>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </Button>
                {draft.status === 'Draft' && (
                  <Button
                    size="sm"
                    onClick={() => store.updateCommDraftStatus(draft.id, 'Simulated Sent')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Simulated Sent
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Notification Draft (Demo)"
        subtitle="Saved to local browser storage only."
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Channel" required>
              <select value={channel} onChange={(e) => setChannel(e.target.value as CommDraft['channel'])} className={inputCls}>
                <option>WhatsApp Notification Demo</option>
                <option>Local Reminder</option>
              </select>
            </Field>
            <Field label="Event Type" required>
              <select value={eventType} onChange={(e) => applyTemplate(e.target.value as CommDraft['eventType'])} className={inputCls}>
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Recipient Alias (Fictional)" required>
              <input value={recipientAlias} onChange={(e) => setRecipientAlias(e.target.value)} required placeholder="Baybreeze Facility Desk" className={inputCls} />
            </Field>
            <Field label="Related Record Ref">
              <input value={relatedRef} onChange={(e) => setRelatedRef(e.target.value)} placeholder="VS-0006 / INV-0001" className={inputCls} />
            </Field>
          </div>
          <Field label="Draft Message" required>
            <textarea rows={4} required value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Local Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
