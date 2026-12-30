import type { PoolCareStateData } from '@/types/domain';
import { filterByBranch, getDashboardMetrics } from './calculations';
import { formatINR } from './utils';

export interface AssistantAnswer {
  id: string;
  query: string;
  timestamp: string;
  summary: string;
  appliedFilterLabel: string;
  highlights: Array<{ label: string; value: string }>;
  records: Array<{ refCode: string; title: string; status: string; route: string }>;
  abstained?: boolean;
}

export const SUGGESTED_QUESTIONS = [
  'Which visits are overdue?',
  'Show recorded reading exceptions',
  'Which equipment tickets are open?',
  'Which contracts are due for renewal?',
  'Summarize billing and outstanding revenue',
  'Which supplies are low stock or expiring soon?',
  'Give me a branch status summary',
];

export function runLocalAssistant(
  queryRaw: string,
  data: PoolCareStateData,
  activeBranchId: string
): AssistantAnswer {
  const q = queryRaw.trim().toLowerCase();
  const branchName =
    activeBranchId === 'ALL'
      ? 'All Branches (Combined)'
      : data.branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;
  const metrics = getDashboardMetrics(data, activeBranchId);
  const now = new Date().toISOString();

  // Abstain on dosing / chemical / safety / repair / medical advice
  const unsafeTerms = ['dose', 'dosage', 'chlorine amount', 'how much acid', 'mix chemical', 'repair step', 'safe to swim', 'predict', 'forecast next year'];
  if (unsafeTerms.some((t) => q.includes(t))) {
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Policy Guardrail`,
      summary:
        'I cannot provide chemical dosing, treatment recommendations, repair instructions, safety clearance, or external predictions. This is a simulated local assistant strictly limited to summarizing your stored fictional records.',
      highlights: [],
      records: [],
      abstained: true,
    };
  }

  if (q.includes('overdue') || q.includes('missed')) {
    const overdue = filterByBranch(data.visits, activeBranchId).filter((v) => v.status === 'Overdue');
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Visits where status = Overdue`,
      summary:
        overdue.length > 0
          ? `Found ${overdue.length} visit record(s) currently marked Overdue in ${branchName}. Review and reschedule them in Contracts & Visit Calendar.`
          : `No visits are currently marked Overdue in ${branchName}.`,
      highlights: [
        { label: 'Overdue Visits', value: String(overdue.length) },
        { label: 'Total Scheduled', value: String(metrics.scheduledVisits) },
      ],
      records: overdue.map((v) => ({
        refCode: v.refCode,
        title: `${v.poolRef} · ${v.scheduledDate} (${v.timeSlot})`,
        status: v.status,
        route: '/contracts',
      })),
    };
  }

  if (q.includes('reading') || q.includes('exception') || q.includes('ph') || q.includes('band')) {
    const ex = filterByBranch(data.readings, activeBranchId).filter(
      (r) => !r.archived && r.status === 'Exception Logged'
    );
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Readings where status = Exception Logged`,
      summary:
        ex.length > 0
          ? `${ex.length} manually recorded reading(s) fell outside their operator-configured comparison bands. No treatment guidance is generated; please perform a manual supervisor review.`
          : `All recorded readings in ${branchName} are within configured comparison bands or already reviewed.`,
      highlights: [
        { label: 'Exceptions Logged', value: String(ex.length) },
        { label: 'Total Active Readings', value: String(metrics.totalReadings) },
      ],
      records: ex.map((r) => ({
        refCode: r.refCode,
        title: `${r.poolRef} · ${r.parameterLabel}: ${r.enteredValue} ${r.unit} (Band ${r.bandMin}–${r.bandMax})`,
        status: r.status,
        route: '/readings',
      })),
    };
  }

  if (q.includes('ticket') || q.includes('equipment') || q.includes('work order')) {
    const open = filterByBranch(data.workOrders, activeBranchId).filter(
      (w) => !w.archived && (w.status === 'Open' || w.status === 'Assigned' || w.status === 'In Review')
    );
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Work Orders not Completed/Cancelled`,
      summary: `There are ${open.length} open or under-review equipment work order ticket(s) in ${branchName}.`,
      highlights: [
        { label: 'Open Tickets', value: String(open.length) },
        { label: 'Total Tickets', value: String(metrics.totalTickets) },
      ],
      records: open.map((w) => ({
        refCode: w.refCode,
        title: `${w.equipmentIdLabel} (${w.poolRef}) — ${w.reportedIssue}`,
        status: w.status,
        route: '/equipment',
      })),
    };
  }

  if (q.includes('renewal') || q.includes('contract') || q.includes('expir')) {
    if (q.includes('supply') || q.includes('stock') || q.includes('sku')) {
      const flagged = filterByBranch(data.supplies, activeBranchId).filter(
        (s) => !s.archived && (s.status === 'Low Stock' || s.status === 'Expiring Soon')
      );
      return {
        id: `ast-${Date.now()}`,
        query: queryRaw,
        timestamp: now,
        appliedFilterLabel: `Branch: ${branchName} · Supplies Low Stock or Expiring Soon`,
        summary: `Found ${flagged.length} supply item(s) requiring inventory clerk review.`,
        highlights: [{ label: 'Flagged SKUs', value: String(flagged.length) }],
        records: flagged.map((s) => ({
          refCode: s.sku,
          title: `${s.name} · Stock ${s.stockQty} ${s.unit} · Exp ${s.expiryDate}`,
          status: s.status,
          route: '/supplies',
        })),
      };
    }

    const due = filterByBranch(data.contracts, activeBranchId).filter(
      (c) => !c.archived && c.status === 'Renewal Due'
    );
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Contracts with Renewal Due`,
      summary: `${due.length} contract(s) are explicitly flagged Renewal Due (${metrics.renewalsDue} within 30 days total) in ${branchName}.`,
      highlights: [
        { label: 'Renewals Due (30d)', value: String(metrics.renewalsDue) },
        { label: 'Active Contracts', value: String(metrics.activeContracts) },
      ],
      records: due.map((c) => ({
        refCode: c.refCode,
        title: `${c.poolRef} · ${c.packageName} · Renew ${c.renewalDate}`,
        status: c.status,
        route: '/contracts',
      })),
    };
  }

  if (q.includes('supply') || q.includes('stock') || q.includes('inventory')) {
    const flagged = filterByBranch(data.supplies, activeBranchId).filter(
      (s) => !s.archived && (s.status === 'Low Stock' || s.status === 'Expiring Soon')
    );
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Supplies Low Stock / Expiring Soon`,
      summary: `Found ${flagged.length} supply SKU(s) marked Low Stock or Expiring Soon in ${branchName}.`,
      highlights: [{ label: 'Flagged SKUs', value: String(flagged.length) }],
      records: flagged.map((s) => ({
        refCode: s.sku,
        title: `${s.name} · ${s.stockQty} ${s.unit} (Reorder ≤ ${s.reorderLevel})`,
        status: s.status,
        route: '/supplies',
      })),
    };
  }

  if (q.includes('revenue') || q.includes('billing') || q.includes('invoice') || q.includes('paid') || q.includes('outstanding')) {
    const openInv = filterByBranch(data.invoices, activeBranchId).filter(
      (i) => !i.archived && i.status !== 'Void / Reversed' && i.outstandingAmount > 0
    );
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Active non-voided Invoices`,
      summary: `Total billed in ${branchName} is ${formatINR(metrics.revenueBilled)}, with ${formatINR(metrics.revenueCollected)} recorded paid and ${formatINR(metrics.outstandingTotal)} outstanding across ${openInv.length} open invoice(s).`,
      highlights: [
        { label: 'Billed (Demo)', value: formatINR(metrics.revenueBilled) },
        { label: 'Collected', value: formatINR(metrics.revenueCollected) },
        { label: 'Outstanding', value: formatINR(metrics.outstandingTotal) },
      ],
      records: openInv.map((i) => ({
        refCode: i.refCode,
        title: `${i.customerName} · Due ${formatINR(i.outstandingAmount)}`,
        status: i.status,
        route: '/billing',
      })),
    };
  }

  if (q.includes('summary') || q.includes('status') || q.includes('overview') || q.includes('branch') || q.includes('pool')) {
    return {
      id: `ast-${Date.now()}`,
      query: queryRaw,
      timestamp: now,
      appliedFilterLabel: `Branch: ${branchName} · Derived Dashboard Selectors`,
      summary: `Current demo snapshot for ${branchName}: ${metrics.poolsServiced} active pools (${metrics.poolsTotal} total), ${metrics.visitsOverdue} overdue visit(s), ${metrics.readingExceptions} reading exception(s), ${metrics.openTickets} open equipment ticket(s), ${metrics.renewalsDue} contract renewal(s) due within 30 days, and ${formatINR(metrics.revenueBilled)} billed.`,
      highlights: [
        { label: 'Pools Active', value: `${metrics.poolsServiced}/${metrics.poolsTotal}` },
        { label: 'Overdue Visits', value: String(metrics.visitsOverdue) },
        { label: 'Reading Exceptions', value: String(metrics.readingExceptions) },
        { label: 'Open Tickets', value: String(metrics.openTickets) },
      ],
      records: [],
    };
  }

  return {
    id: `ast-${Date.now()}`,
    query: queryRaw,
    timestamp: now,
    appliedFilterLabel: `Branch: ${branchName} · Unmatched Query`,
    summary:
      'I could not match that question to a supported local rule. Try asking about overdue visits, reading exceptions, equipment tickets, contract renewals, supplies, billing/revenue, or a branch status summary.',
    highlights: [],
    records: [],
    abstained: true,
  };
}
