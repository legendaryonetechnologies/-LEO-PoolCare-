import { addDays, format, parseISO, differenceInCalendarDays, isBefore, isValid } from 'date-fns';
import type {
  InvoiceLineItem,
  PoolCareStateData,
  ServiceContract,
  ServiceFrequency,
  SupplyItem,
  VisitRecord,
  WaterReading,
} from '@/types/domain';
import { roundMoney, todayISO } from './utils';

export function isWithinBand(value: number, bandMin: number, bandMax: number): boolean {
  return value >= bandMin && value <= bandMax;
}

export function deriveReadingStatus(
  value: number,
  bandMin: number,
  bandMax: number,
  alreadyReviewed = false
): WaterReading['status'] {
  if (alreadyReviewed) return 'Reviewed';
  return isWithinBand(value, bandMin, bandMax) ? 'Within Band' : 'Exception Logged';
}

export function generateVisitDates(
  startDate: string,
  endDate: string,
  frequency: ServiceFrequency,
  maxCount = 24
): string[] {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (!isValid(start) || !isValid(end) || end < start) return [];

  const stepDays =
    frequency === 'Weekly'
      ? 7
      : frequency === 'Twice Weekly'
        ? 3
        : frequency === 'Bi-Weekly'
          ? 14
          : 30;

  const dates: string[] = [];
  let cursor = start;
  let idx = 0;
  while (cursor <= end && dates.length < maxCount) {
    dates.push(format(cursor, 'yyyy-MM-dd'));
    cursor = addDays(cursor, frequency === 'Twice Weekly' && idx % 2 === 1 ? 4 : stepDays);
    idx += 1;
  }
  return dates;
}

export function findVisitOverlap(
  visits: VisitRecord[],
  candidate: {
    id?: string;
    assignedStaffId: string;
    scheduledDate: string;
    timeSlot: string;
  }
): VisitRecord | undefined {
  return visits.find(
    (v) =>
      v.id !== candidate.id &&
      v.status !== 'Cancelled' &&
      v.assignedStaffId === candidate.assignedStaffId &&
      v.scheduledDate === candidate.scheduledDate &&
      v.timeSlot === candidate.timeSlot
  );
}

export function calculateInvoiceTotals(params: {
  lineItems: InvoiceLineItem[];
  discountAmount?: number;
  taxRatePercent?: number;
  depositAmount?: number;
  paidAmount?: number;
}) {
  const subtotal = roundMoney(
    params.lineItems.reduce((sum, item) => sum + roundMoney(item.qty * item.rate), 0)
  );
  const extrasAmount = roundMoney(
    params.lineItems
      .filter((i) => i.kind === 'extra' || i.kind === 'supply')
      .reduce((sum, item) => sum + roundMoney(item.qty * item.rate), 0)
  );
  const discountAmount = roundMoney(Math.max(0, Math.min(params.discountAmount ?? 0, subtotal)));
  const taxableBase = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxRate = Math.max(0, params.taxRatePercent ?? 0);
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const depositAmount = roundMoney(Math.max(0, params.depositAmount ?? 0));
  const totalAmount = roundMoney(taxableBase + taxAmount);
  const paidAmount = roundMoney(Math.max(0, params.paidAmount ?? 0));
  const outstandingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));

  return {
    subtotal,
    extrasAmount,
    discountAmount,
    taxableBase,
    taxAmount,
    depositAmount,
    totalAmount,
    paidAmount,
    outstandingAmount,
  };
}

export function deriveSupplyStatus(item: Pick<SupplyItem, 'stockQty' | 'reorderLevel' | 'expiryDate' | 'archived'>): SupplyItem['status'] {
  if (item.archived) return 'Archived';
  const today = parseISO(todayISO());
  const expiry = parseISO(item.expiryDate);
  if (isValid(expiry) && differenceInCalendarDays(expiry, today) <= 30) {
    return 'Expiring Soon';
  }
  if (item.stockQty <= item.reorderLevel) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export function filterByBranch<T extends { branchId: string }>(
  items: T[],
  activeBranchId: string
): T[] {
  if (!activeBranchId || activeBranchId === 'ALL') return items;
  return items.filter((i) => i.branchId === activeBranchId);
}

export function getDashboardMetrics(data: PoolCareStateData, activeBranchId: string) {
  const pools = filterByBranch(data.pools, activeBranchId).filter((p) => !p.archived);
  const contracts = filterByBranch(data.contracts, activeBranchId).filter((c) => !c.archived);
  const visits = filterByBranch(data.visits, activeBranchId);
  const readings = filterByBranch(data.readings, activeBranchId).filter((r) => !r.archived);
  const workOrders = filterByBranch(data.workOrders, activeBranchId).filter((w) => !w.archived);
  const invoices = filterByBranch(data.invoices, activeBranchId).filter((i) => !i.archived && i.status !== 'Void / Reversed');
  const supplies = filterByBranch(data.supplies, activeBranchId).filter((s) => !s.archived);

  const today = parseISO(todayISO());

  const poolsServiced = pools.filter((p) => p.status === 'Active').length;
  const completedVisits = visits.filter((v) => v.status === 'Completed').length;
  const scheduledVisits = visits.filter((v) => v.status !== 'Cancelled').length;
  const visitsOverdue = visits.filter((v) => {
    if (v.status === 'Overdue') return true;
    if (v.status === 'Scheduled' || v.status === 'Assigned') {
      const d = parseISO(v.scheduledDate);
      return isValid(d) && isBefore(d, today);
    }
    return false;
  }).length;

  const readingExceptions = readings.filter((r) => r.status === 'Exception Logged').length;
  const openTickets = workOrders.filter((w) => w.status === 'Open' || w.status === 'Assigned' || w.status === 'In Review').length;

  const renewalsDue = contracts.filter((c) => {
    if (c.status === 'Renewal Due') return true;
    if (c.status === 'Active') {
      const rd = parseISO(c.renewalDate);
      return isValid(rd) && differenceInCalendarDays(rd, today) <= 30;
    }
    return false;
  }).length;

  const revenueBilled = roundMoney(invoices.reduce((sum, inv) => sum + inv.totalAmount, 0));
  const revenueCollected = roundMoney(invoices.reduce((sum, inv) => sum + inv.paidAmount, 0));
  const outstandingTotal = roundMoney(invoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0));
  const lowStockCount = supplies.filter((s) => s.status === 'Low Stock' || s.status === 'Expiring Soon').length;

  return {
    poolsTotal: pools.length,
    poolsServiced,
    completedVisits,
    scheduledVisits,
    visitCompletionRate: scheduledVisits > 0 ? Math.round((completedVisits / scheduledVisits) * 100) : 0,
    visitsOverdue,
    readingExceptions,
    totalReadings: readings.length,
    openTickets,
    totalTickets: workOrders.length,
    renewalsDue,
    activeContracts: contracts.filter((c) => c.status === 'Active' || c.status === 'Renewal Due').length,
    revenueBilled,
    revenueCollected,
    outstandingTotal,
    lowStockCount,
  };
}

export function contractHasActiveReferences(contract: ServiceContract, visits: VisitRecord[], invoices: { contractId: string; status: string }[]): boolean {
  return (
    visits.some((v) => v.contractId === contract.id && v.status !== 'Cancelled') ||
    invoices.some((i) => i.contractId === contract.id && i.status !== 'Void / Reversed')
  );
}
