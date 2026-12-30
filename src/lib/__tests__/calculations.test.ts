import { describe, it, expect } from 'vitest';
import {
  calculateInvoiceTotals,
  deriveReadingStatus,
  findVisitOverlap,
  generateVisitDates,
  getDashboardMetrics,
} from '../calculations';
import { validateSnapshot } from '../repository';
import { createSeedData } from '@/data/seed';
import { runLocalAssistant } from '../assistant';

describe('LEO PoolCare domain calculations', () => {
  it('computes invoice totals with discount, tax, and separate deposit safely', () => {
    const totals = calculateInvoiceTotals({
      lineItems: [
        { id: '1', description: 'Sub', qty: 1, rate: 10000, amount: 10000, kind: 'subscription' },
        { id: '2', description: 'Extra', qty: 2, rate: 500, amount: 1000, kind: 'extra' },
      ],
      discountAmount: 1000,
      taxRatePercent: 18,
      depositAmount: 2000,
      paidAmount: 5000,
    });

    expect(totals.subtotal).toBe(11000);
    expect(totals.extrasAmount).toBe(1000);
    expect(totals.taxableBase).toBe(10000);
    expect(totals.taxAmount).toBe(1800);
    expect(totals.totalAmount).toBe(11800);
    expect(totals.outstandingAmount).toBe(6800);
    expect(totals.depositAmount).toBe(2000);
  });

  it('flags readings outside operator-configured comparison band', () => {
    expect(deriveReadingStatus(7.4, 7.2, 7.6)).toBe('Within Band');
    expect(deriveReadingStatus(8.1, 7.2, 7.6)).toBe('Exception Logged');
    expect(deriveReadingStatus(6.9, 7.2, 7.6, true)).toBe('Reviewed');
  });

  it('detects overlapping staff/date/time-slot visits', () => {
    const seed = createSeedData();
    const conflict = findVisitOverlap(seed.visits, {
      assignedStaffId: 'st-03',
      scheduledDate: seed.visits[0].scheduledDate,
      timeSlot: seed.visits[0].timeSlot,
    });
    expect(conflict).toBeDefined();
    expect(conflict?.refCode).toBe(seed.visits[0].refCode);
  });

  it('generates recurring visit dates accurately', () => {
    const dates = generateVisitDates('2026-01-01', '2026-01-31', 'Weekly', 10);
    expect(dates.length).toBeGreaterThanOrEqual(4);
    expect(dates[0]).toBe('2026-01-01');
  });

  it('validates seed snapshot and rejects corrupted backup JSON', () => {
    const seed = createSeedData();
    expect(validateSnapshot(seed).ok).toBe(true);
    expect(validateSnapshot({ schemaVersion: 99 }).ok).toBe(false);
    expect(validateSnapshot(null).ok).toBe(false);
  });

  it('computes reconciled dashboard metrics and assistant abstains on dosing advice', () => {
    const seed = createSeedData();
    const m = getDashboardMetrics(seed, 'ALL');
    expect(m.poolsTotal).toBe(9);
    expect(m.readingExceptions).toBeGreaterThan(0);

    const safeReply = runLocalAssistant('how much chlorine dose should I add?', seed, 'ALL');
    expect(safeReply.abstained).toBe(true);

    const overdueReply = runLocalAssistant('Which visits are overdue?', seed, 'ALL');
    expect(overdueReply.abstained).toBeFalsy();
    expect(overdueReply.records.length).toBeGreaterThan(0);
  });
});
