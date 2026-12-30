import { create } from 'zustand';
import type {
  AppSettings,
  AuditLogEntry,
  Branch,
  CommDraft,
  Customer,
  DemoRoleId,
  EquipmentAsset,
  InvoiceLineItem,
  InvoiceRecord,
  ModuleKey,
  PaymentRecord,
  PoolCareStateData,
  PoolProfile,
  ServiceContract,
  StaffMember,
  SupplyItem,
  SupplyMovement,
  VisitRecord,
  WaterReading,
  WorkOrder,
} from '@/types/domain';
import { poolCareRepository } from '@/lib/repository';
import {
  calculateInvoiceTotals,
  deriveReadingStatus,
  deriveSupplyStatus,
  findVisitOverlap,
  generateVisitDates,
} from '@/lib/calculations';
import { nextRefCode, nowISO, roundMoney, todayISO, uid } from '@/lib/utils';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  refCode?: string;
}

interface PoolCareStore extends PoolCareStateData {
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Settings / session
  setActiveRole: (roleId: DemoRoleId) => void;
  setActiveBranch: (branchId: string) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult;
  addCustomer: (customer: Omit<Customer, 'id' | 'code'>) => ActionResult;
  addStaff: (staff: Omit<StaffMember, 'id' | 'code'>) => ActionResult;

  // 01 Pools
  createPool: (input: Omit<PoolProfile, 'id' | 'refCode' | 'archived' | 'createdAt' | 'updatedAt' | 'customerName'>) => ActionResult;
  updatePool: (id: string, patch: Partial<PoolProfile>) => ActionResult;
  toggleArchivePool: (id: string, reason?: string) => ActionResult;

  // 02 Contracts & Visits
  createContract: (
    input: Omit<ServiceContract, 'id' | 'refCode' | 'poolRef' | 'assignedStaffName' | 'archived' | 'createdAt' | 'updatedAt'>,
    autoGenerateVisits?: boolean
  ) => ActionResult;
  updateContract: (id: string, patch: Partial<ServiceContract>) => ActionResult;
  toggleArchiveContract: (id: string, reason?: string) => ActionResult;
  scheduleVisit: (
    input: Omit<VisitRecord, 'id' | 'refCode' | 'contractRef' | 'poolRef' | 'assignedStaffName' | 'createdAt' | 'updatedAt'>,
    allowOverlap?: boolean
  ) => ActionResult;
  updateVisitStatus: (
    id: string,
    status: VisitRecord['status'],
    checklistResult?: VisitRecord['checklistResult'],
    summaryNote?: string
  ) => ActionResult;
  rescheduleVisit: (id: string, scheduledDate: string, timeSlot: string, assignedStaffId?: string) => ActionResult;

  // 03 Water Readings
  logReading: (
    input: Omit<WaterReading, 'id' | 'refCode' | 'poolRef' | 'visitRef' | 'status' | 'archived' | 'createdAt' | 'updatedAt'>
  ) => ActionResult;
  reviewReading: (id: string, note: string) => ActionResult;
  toggleArchiveReading: (id: string) => ActionResult;

  // 04 Equipment & Work Orders
  createEquipment: (
    input: Omit<EquipmentAsset, 'id' | 'refCode' | 'poolRef' | 'archived' | 'createdAt' | 'updatedAt'>
  ) => ActionResult;
  updateEquipment: (id: string, patch: Partial<EquipmentAsset>) => ActionResult;
  createWorkOrder: (
    input: Omit<WorkOrder, 'id' | 'refCode' | 'poolRef' | 'equipmentIdLabel' | 'modelLabel' | 'visitRef' | 'technicianName' | 'archived' | 'createdAt' | 'updatedAt'>
  ) => ActionResult;
  updateWorkOrderStatus: (id: string, status: WorkOrder['status'], completionNote?: string) => ActionResult;

  // 05 Supplies & Movements
  createSupplyItem: (
    input: Omit<SupplyItem, 'id' | 'refCode' | 'status' | 'archived' | 'createdAt' | 'updatedAt'>
  ) => ActionResult;
  recordSupplyMovement: (input: {
    supplyItemId: string;
    movementType: SupplyMovement['movementType'];
    issuedQty: number;
    returnedQty: number;
    visitId?: string;
    checklistResult: string;
    notes: string;
  }) => ActionResult;

  // 06 Billing & Payments
  createInvoice: (input: {
    contractId: string;
    periodLabel: string;
    visitsCount: number;
    lineItems: InvoiceLineItem[];
    discountAmount: number;
    taxRatePercent: number;
    depositAmount: number;
    dueDate: string;
    notes: string;
    postImmediately?: boolean;
  }) => ActionResult;
  postInvoice: (id: string) => ActionResult;
  recordPayment: (input: {
    invoiceId: string;
    amount: number;
    date: string;
    mode: PaymentRecord['mode'];
    referencePlaceholder: string;
    note: string;
  }) => ActionResult;
  voidInvoice: (id: string, reason: string) => ActionResult;
  updateInvoiceReminder: (id: string, reminderStatus: InvoiceRecord['reminderStatus']) => ActionResult;

  // Communications
  createCommDraft: (input: Omit<CommDraft, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateCommDraftStatus: (id: string, status: CommDraft['status'], message?: string) => ActionResult;

  // Backup / Restore / Reset
  restoreFromJson: (rawJson: string) => { ok: boolean; errors: string[] };
  resetDemoData: () => void;
}

function getActor(state: PoolCareStateData) {
  const match = state.staff.find((s) => s.roleId === state.settings.activeRoleId);
  return {
    name: match?.name ?? 'Demo Administrator',
    role: state.settings.activeRoleId,
  };
}

function makeAudit(
  state: PoolCareStateData,
  module: ModuleKey | 'system',
  action: string,
  entityRef: string,
  summary: string,
  branchId?: string,
  reason?: string
): AuditLogEntry {
  const actor = getActor(state);
  return {
    id: uid('aud'),
    timestamp: nowISO(),
    actorName: actor.name,
    actorRole: actor.role,
    branchId: branchId ?? state.settings.activeBranchId,
    module,
    action,
    entityRef,
    summary,
    reason,
  };
}

function extractData(s: PoolCareStore): PoolCareStateData {
  return {
    schemaVersion: s.schemaVersion,
    lastUpdatedAt: nowISO(),
    settings: s.settings,
    branches: s.branches,
    staff: s.staff,
    customers: s.customers,
    pools: s.pools,
    contracts: s.contracts,
    visits: s.visits,
    readings: s.readings,
    equipment: s.equipment,
    workOrders: s.workOrders,
    supplies: s.supplies,
    supplyMovements: s.supplyMovements,
    invoices: s.invoices,
    payments: s.payments,
    commDrafts: s.commDrafts,
    auditLogs: s.auditLogs,
  };
}

function persist(get: () => PoolCareStore) {
  poolCareRepository.save(extractData(get()));
}

const initialData = poolCareRepository.load();

// Apply initial theme class
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialData.settings.theme === 'dark');
}

export const usePoolCareStore = create<PoolCareStore>((set, get) => ({
  ...initialData,
  toasts: [],

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  pushToast: (toast) => {
    const id = uid('tst');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    }
  },

  setActiveRole: (roleId) => {
    set((s) => ({
      settings: { ...s.settings, activeRoleId: roleId },
      auditLogs: [
        makeAudit(s, 'system', 'ROLE_SWITCHED', roleId, `Switched demo session role to ${roleId}.`),
        ...s.auditLogs,
      ],
    }));
    persist(get);
  },

  setActiveBranch: (branchId) => {
    set((s) => ({
      settings: { ...s.settings, activeBranchId: branchId },
    }));
    persist(get);
  },

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    set((s) => ({
      settings: { ...s.settings, theme },
    }));
    persist(get);
  },

  updateSettings: (patch) => {
    set((s) => ({
      settings: { ...s.settings, ...patch },
      auditLogs: [
        makeAudit(s, 'settings', 'SETTINGS_UPDATED', 'SETTINGS', 'Updated application settings.'),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: 'Settings saved', description: 'Changes applied locally and on printable outputs.' });
  },

  addBranch: (branch) => {
    if (!branch.name.trim() || !branch.code.trim()) {
      return { ok: false, error: 'Branch name and code are required.' };
    }
    if (get().branches.some((b) => b.code.toLowerCase() === branch.code.trim().toLowerCase())) {
      return { ok: false, error: 'Branch code must be unique.' };
    }
    const id = uid('br');
    set((s) => ({
      branches: [...s.branches, { ...branch, id }],
      auditLogs: [
        makeAudit(s, 'settings', 'BRANCH_CREATED', branch.code, `Created branch ${branch.name}.`, id),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    return { ok: true, id, refCode: branch.code };
  },

  addCustomer: (customer) => {
    if (!customer.name.trim()) return { ok: false, error: 'Customer name is required.' };
    const code = nextRefCode('CUST', get().customers.map((c) => c.code));
    const id = uid('cu');
    set((s) => ({
      customers: [...s.customers, { ...customer, id, code }],
      auditLogs: [
        makeAudit(s, 'pools', 'CUSTOMER_CREATED', code, `Added customer alias ${customer.name}.`, customer.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    return { ok: true, id, refCode: code };
  },

  addStaff: (staff) => {
    if (!staff.name.trim()) return { ok: false, error: 'Staff name is required.' };
    const code = nextRefCode('EMP', get().staff.map((st) => st.code));
    const id = uid('st');
    set((s) => ({
      staff: [...s.staff, { ...staff, id, code }],
      auditLogs: [
        makeAudit(s, 'settings', 'STAFF_CREATED', code, `Added staff demo record ${staff.name}.`, staff.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    return { ok: true, id, refCode: code };
  },

  createPool: (input) => {
    const state = get();
    if (!input.poolIdLabel.trim() || !input.site.trim() || !input.customerId) {
      return { ok: false, error: 'Customer, site, and Pool ID label are required.' };
    }
    if (input.volumeValue <= 0) {
      return { ok: false, error: 'Entered pool volume must be greater than zero.' };
    }
    if (state.pools.some((p) => !p.archived && p.poolIdLabel.toLowerCase() === input.poolIdLabel.trim().toLowerCase())) {
      return { ok: false, error: `Pool ID "${input.poolIdLabel}" already exists.` };
    }
    const customer = state.customers.find((c) => c.id === input.customerId);
    if (!customer) return { ok: false, error: 'Selected customer record was not found.' };

    const refCode = nextRefCode(state.settings.numberingPrefixes.pool, state.pools.map((p) => p.refCode));
    const id = uid('pl');
    const now = nowISO();
    const record: PoolProfile = {
      ...input,
      id,
      refCode,
      customerName: customer.name,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      pools: [record, ...s.pools],
      auditLogs: [
        makeAudit(s, 'pools', 'POOL_CREATED', refCode, `Created pool profile ${input.poolIdLabel} for ${customer.name}.`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Pool ${refCode} created`, description: `${input.poolIdLabel} added to registry.` });
    return { ok: true, id, refCode };
  },

  updatePool: (id, patch) => {
    const state = get();
    const existing = state.pools.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Pool record not found.' };
    if (patch.volumeValue !== undefined && patch.volumeValue <= 0) {
      return { ok: false, error: 'Pool volume must be greater than zero.' };
    }
    const customerName = patch.customerId
      ? state.customers.find((c) => c.id === patch.customerId)?.name ?? existing.customerName
      : existing.customerName;
    set((s) => ({
      pools: s.pools.map((p) =>
        p.id === id ? { ...p, ...patch, customerName, updatedAt: nowISO() } : p
      ),
      auditLogs: [
        makeAudit(s, 'pools', 'POOL_UPDATED', existing.refCode, `Updated pool profile ${existing.poolIdLabel}.`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Pool ${existing.refCode} updated` });
    return { ok: true, id, refCode: existing.refCode };
  },

  toggleArchivePool: (id, reason) => {
    const state = get();
    const existing = state.pools.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Pool record not found.' };
    const activeContracts = state.contracts.some(
      (c) => c.poolId === id && !c.archived && (c.status === 'Active' || c.status === 'Renewal Due')
    );
    if (!existing.archived && activeContracts) {
      return { ok: false, error: 'Cannot archive pool while an active or renewal-due contract exists.' };
    }
    const nextArchived = !existing.archived;
    set((s) => ({
      pools: s.pools.map((p) =>
        p.id === id
          ? { ...p, archived: nextArchived, status: nextArchived ? 'Archived' : 'Active', updatedAt: nowISO() }
          : p
      ),
      auditLogs: [
        makeAudit(
          s,
          'pools',
          nextArchived ? 'POOL_ARCHIVED' : 'POOL_RESTORED',
          existing.refCode,
          `${nextArchived ? 'Archived' : 'Restored'} pool ${existing.poolIdLabel}.`,
          existing.branchId,
          reason
        ),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'info', title: `${existing.refCode} ${nextArchived ? 'archived' : 'restored'}` });
    return { ok: true, id, refCode: existing.refCode };
  },

  createContract: (input, autoGenerateVisits = true) => {
    const state = get();
    const pool = state.pools.find((p) => p.id === input.poolId);
    const staff = state.staff.find((st) => st.id === input.assignedStaffId);
    if (!pool) return { ok: false, error: 'Linked pool profile is required.' };
    if (!staff) return { ok: false, error: 'Assigned staff member is required.' };
    if (input.monthlyFee < 0) return { ok: false, error: 'Monthly fee cannot be negative.' };
    if (input.endDate < input.startDate) {
      return { ok: false, error: 'Contract end date cannot precede start date.' };
    }

    const refCode = nextRefCode(state.settings.numberingPrefixes.contract, state.contracts.map((c) => c.refCode));
    const id = uid('ct');
    const now = nowISO();
    const contract: ServiceContract = {
      ...input,
      id,
      refCode,
      poolRef: pool.refCode,
      assignedStaffName: staff.name,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const generatedVisits: VisitRecord[] = [];
    if (autoGenerateVisits) {
      const dates = generateVisitDates(input.startDate, input.endDate, input.serviceFrequency, 6);
      const existingRefs = state.visits.map((v) => v.refCode);
      for (const date of dates) {
        const vRef = nextRefCode(state.settings.numberingPrefixes.visit, [
          ...existingRefs,
          ...generatedVisits.map((g) => g.refCode),
        ]);
        generatedVisits.push({
          id: uid('vs'),
          refCode: vRef,
          branchId: input.branchId,
          contractId: id,
          contractRef: refCode,
          poolId: pool.id,
          poolRef: pool.refCode,
          scheduledDate: date,
          timeSlot: input.preferredWindow,
          assignedStaffId: staff.id,
          assignedStaffName: staff.name,
          status: 'Scheduled',
          checklistResult: 'Pending',
          summaryNote: `Auto-generated from contract ${refCode} (${input.serviceFrequency}).`,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    set((s) => ({
      contracts: [contract, ...s.contracts],
      visits: [...generatedVisits, ...s.visits],
      auditLogs: [
        makeAudit(
          s,
          'contracts',
          'CONTRACT_CREATED',
          refCode,
          `Created contract ${refCode} for ${pool.refCode} with ${generatedVisits.length} initial visit(s).`,
          input.branchId
        ),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({
      tone: 'success',
      title: `Contract ${refCode} saved`,
      description: generatedVisits.length > 0 ? `${generatedVisits.length} visit slot(s) added to calendar.` : undefined,
    });
    return { ok: true, id, refCode };
  },

  updateContract: (id, patch) => {
    const state = get();
    const existing = state.contracts.find((c) => c.id === id);
    if (!existing) return { ok: false, error: 'Contract not found.' };
    const start = patch.startDate ?? existing.startDate;
    const end = patch.endDate ?? existing.endDate;
    if (end < start) return { ok: false, error: 'End date cannot precede start date.' };
    const assignedStaffName = patch.assignedStaffId
      ? state.staff.find((st) => st.id === patch.assignedStaffId)?.name ?? existing.assignedStaffName
      : existing.assignedStaffName;
    set((s) => ({
      contracts: s.contracts.map((c) =>
        c.id === id ? { ...c, ...patch, assignedStaffName, updatedAt: nowISO() } : c
      ),
      auditLogs: [
        makeAudit(s, 'contracts', 'CONTRACT_UPDATED', existing.refCode, `Updated contract ${existing.refCode}.`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Contract ${existing.refCode} updated` });
    return { ok: true, id, refCode: existing.refCode };
  },

  toggleArchiveContract: (id, reason) => {
    const state = get();
    const existing = state.contracts.find((c) => c.id === id);
    if (!existing) return { ok: false, error: 'Contract not found.' };
    const nextArchived = !existing.archived;
    set((s) => ({
      contracts: s.contracts.map((c) =>
        c.id === id ? { ...c, archived: nextArchived, updatedAt: nowISO() } : c
      ),
      auditLogs: [
        makeAudit(
          s,
          'contracts',
          nextArchived ? 'CONTRACT_ARCHIVED' : 'CONTRACT_RESTORED',
          existing.refCode,
          `${nextArchived ? 'Archived' : 'Restored'} contract ${existing.refCode}.`,
          existing.branchId,
          reason
        ),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    return { ok: true, id, refCode: existing.refCode };
  },

  scheduleVisit: (input, allowOverlap = false) => {
    const state = get();
    const contract = state.contracts.find((c) => c.id === input.contractId);
    const pool = state.pools.find((p) => p.id === input.poolId);
    const staff = state.staff.find((st) => st.id === input.assignedStaffId);
    if (!contract || !pool || !staff) {
      return { ok: false, error: 'Valid contract, pool, and staff member are required.' };
    }
    const overlap = findVisitOverlap(state.visits, {
      assignedStaffId: input.assignedStaffId,
      scheduledDate: input.scheduledDate,
      timeSlot: input.timeSlot,
    });
    if (overlap && !allowOverlap) {
      return {
        ok: false,
        error: `Schedule conflict: ${staff.name} is already assigned to ${overlap.refCode} (${overlap.poolRef}) on ${input.scheduledDate} (${input.timeSlot}).`,
      };
    }
    const refCode = nextRefCode(state.settings.numberingPrefixes.visit, state.visits.map((v) => v.refCode));
    const id = uid('vs');
    const now = nowISO();
    const visit: VisitRecord = {
      ...input,
      id,
      refCode,
      contractRef: contract.refCode,
      poolRef: pool.refCode,
      assignedStaffName: staff.name,
      overlapOverride: Boolean(overlap && allowOverlap),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      visits: [visit, ...s.visits],
      auditLogs: [
        makeAudit(s, 'contracts', 'VISIT_SCHEDULED', refCode, `Scheduled visit ${refCode} for ${pool.refCode} on ${input.scheduledDate}.`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Visit ${refCode} scheduled`, description: `${input.scheduledDate} · ${input.timeSlot}` });
    return { ok: true, id, refCode };
  },

  updateVisitStatus: (id, status, checklistResult, summaryNote) => {
    const state = get();
    const existing = state.visits.find((v) => v.id === id);
    if (!existing) return { ok: false, error: 'Visit not found.' };
    set((s) => ({
      visits: s.visits.map((v) =>
        v.id === id
          ? {
              ...v,
              status,
              checklistResult: checklistResult ?? v.checklistResult,
              summaryNote: summaryNote ?? v.summaryNote,
              completedAt: status === 'Completed' ? nowISO() : v.completedAt,
              updatedAt: nowISO(),
            }
          : v
      ),
      auditLogs: [
        makeAudit(s, 'contracts', 'VISIT_STATUS_CHANGED', existing.refCode, `Visit ${existing.refCode} marked ${status}.`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Visit ${existing.refCode} → ${status}` });
    return { ok: true, id, refCode: existing.refCode };
  },

  rescheduleVisit: (id, scheduledDate, timeSlot, assignedStaffId) => {
    const state = get();
    const existing = state.visits.find((v) => v.id === id);
    if (!existing) return { ok: false, error: 'Visit not found.' };
    const staffId = assignedStaffId ?? existing.assignedStaffId;
    const staff = state.staff.find((st) => st.id === staffId);
    const overlap = findVisitOverlap(state.visits, {
      id,
      assignedStaffId: staffId,
      scheduledDate,
      timeSlot,
    });
    if (overlap) {
      return {
        ok: false,
        error: `Overlap detected with ${overlap.refCode} (${overlap.poolRef}) at ${timeSlot} on ${scheduledDate}.`,
      };
    }
    set((s) => ({
      visits: s.visits.map((v) =>
        v.id === id
          ? {
              ...v,
              scheduledDate,
              timeSlot,
              assignedStaffId: staffId,
              assignedStaffName: staff?.name ?? v.assignedStaffName,
              status: v.status === 'Overdue' ? 'Scheduled' : v.status,
              updatedAt: nowISO(),
            }
          : v
      ),
      auditLogs: [
        makeAudit(s, 'contracts', 'VISIT_RESCHEDULED', existing.refCode, `Rescheduled ${existing.refCode} to ${scheduledDate} (${timeSlot}).`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Visit ${existing.refCode} rescheduled` });
    return { ok: true, id, refCode: existing.refCode };
  },

  logReading: (input) => {
    const state = get();
    const pool = state.pools.find((p) => p.id === input.poolId);
    if (!pool) return { ok: false, error: 'Valid pool is required.' };
    if (input.bandMax < input.bandMin) {
      return { ok: false, error: 'Comparison band max must be greater than or equal to min.' };
    }
    const visit = input.visitId ? state.visits.find((v) => v.id === input.visitId) : undefined;
    const status = deriveReadingStatus(input.enteredValue, input.bandMin, input.bandMax);
    const refCode = nextRefCode(state.settings.numberingPrefixes.reading, state.readings.map((r) => r.refCode));
    const id = uid('rd');
    const now = nowISO();
    const reading: WaterReading = {
      ...input,
      id,
      refCode,
      poolRef: pool.refCode,
      visitRef: visit?.refCode,
      status,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const nextVisits =
      visit && status === 'Exception Logged'
        ? state.visits.map((v) =>
            v.id === visit.id && v.status !== 'Cancelled'
              ? { ...v, status: 'Exception' as const, checklistResult: 'Follow-up Flagged' as const, updatedAt: now }
              : v
          )
        : state.visits;

    set((s) => ({
      readings: [reading, ...s.readings],
      visits: nextVisits,
      auditLogs: [
        makeAudit(
          s,
          'readings',
          status === 'Exception Logged' ? 'READING_EXCEPTION' : 'READING_LOGGED',
          refCode,
          `Logged ${input.parameterLabel}: ${input.enteredValue} ${input.unit} (${status}).`,
          input.branchId
        ),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({
      tone: status === 'Exception Logged' ? 'warning' : 'success',
      title: `Reading ${refCode} logged`,
      description: status === 'Exception Logged' ? 'Outside operator-configured band — flagged for review.' : 'Within configured band.',
    });
    return { ok: true, id, refCode };
  },

  reviewReading: (id, note) => {
    const state = get();
    const existing = state.readings.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Reading not found.' };
    const actor = getActor(state);
    set((s) => ({
      readings: s.readings.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'Reviewed',
              reviewerName: actor.name,
              reviewNote: note,
              updatedAt: nowISO(),
            }
          : r
      ),
      auditLogs: [
        makeAudit(s, 'readings', 'READING_REVIEWED', existing.refCode, `Reviewed reading ${existing.refCode}: ${note}`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Reading ${existing.refCode} reviewed` });
    return { ok: true, id, refCode: existing.refCode };
  },

  toggleArchiveReading: (id) => {
    const existing = get().readings.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Reading not found.' };
    set((s) => ({
      readings: s.readings.map((r) =>
        r.id === id ? { ...r, archived: !r.archived, updatedAt: nowISO() } : r
      ),
    }));
    persist(get);
    return { ok: true, id, refCode: existing.refCode };
  },

  createEquipment: (input) => {
    const state = get();
    const pool = state.pools.find((p) => p.id === input.poolId);
    if (!pool) return { ok: false, error: 'Linked pool is required.' };
    if (!input.equipmentIdLabel.trim() || !input.modelLabel.trim()) {
      return { ok: false, error: 'Equipment ID label and model label are required.' };
    }
    const refCode = nextRefCode(state.settings.numberingPrefixes.equipment, state.equipment.map((e) => e.refCode));
    const id = uid('eq');
    const now = nowISO();
    const asset: EquipmentAsset = {
      ...input,
      id,
      refCode,
      poolRef: pool.refCode,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      equipment: [asset, ...s.equipment],
      pools: s.pools.map((p) =>
        p.id === pool.id ? { ...p, equipmentRefs: Array.from(new Set([...p.equipmentRefs, refCode])) } : p
      ),
      auditLogs: [
        makeAudit(s, 'equipment', 'EQUIPMENT_CREATED', refCode, `Registered equipment ${input.equipmentIdLabel} on ${pool.refCode}.`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Equipment ${refCode} added` });
    return { ok: true, id, refCode };
  },

  updateEquipment: (id, patch) => {
    const existing = get().equipment.find((e) => e.id === id);
    if (!existing) return { ok: false, error: 'Equipment not found.' };
    set((s) => ({
      equipment: s.equipment.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: nowISO() } : e)),
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Equipment ${existing.refCode} updated` });
    return { ok: true, id, refCode: existing.refCode };
  },

  createWorkOrder: (input) => {
    const state = get();
    const asset = state.equipment.find((e) => e.id === input.equipmentAssetId);
    const pool = state.pools.find((p) => p.id === input.poolId);
    const tech = state.staff.find((st) => st.id === input.technicianId);
    if (!asset || !pool || !tech) {
      return { ok: false, error: 'Valid pool, equipment asset, and technician are required.' };
    }
    if (!input.reportedIssue.trim()) {
      return { ok: false, error: 'Reported issue description is required.' };
    }
    const visit = input.visitId ? state.visits.find((v) => v.id === input.visitId) : undefined;
    const refCode = nextRefCode(state.settings.numberingPrefixes.workOrder, state.workOrders.map((w) => w.refCode));
    const id = uid('wo');
    const now = nowISO();
    const wo: WorkOrder = {
      ...input,
      id,
      refCode,
      poolRef: pool.refCode,
      equipmentIdLabel: asset.equipmentIdLabel,
      modelLabel: asset.modelLabel,
      visitRef: visit?.refCode,
      technicianName: tech.name,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      workOrders: [wo, ...s.workOrders],
      equipment: s.equipment.map((e) =>
        e.id === asset.id ? { ...e, status: 'Issue Reported', updatedAt: now } : e
      ),
      auditLogs: [
        makeAudit(s, 'equipment', 'WORK_ORDER_CREATED', refCode, `Opened ticket ${refCode} on ${asset.equipmentIdLabel}: ${input.reportedIssue}`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Work order ${refCode} created` });
    return { ok: true, id, refCode };
  },

  updateWorkOrderStatus: (id, status, completionNote) => {
    const state = get();
    const existing = state.workOrders.find((w) => w.id === id);
    if (!existing) return { ok: false, error: 'Work order not found.' };
    const actor = getActor(state);
    const now = nowISO();
    set((s) => ({
      workOrders: s.workOrders.map((w) =>
        w.id === id
          ? {
              ...w,
              status,
              completionNote: completionNote ?? w.completionNote,
              completedAt: status === 'Completed' ? now : w.completedAt,
              reviewedBy: status === 'Completed' || status === 'In Review' ? actor.name : w.reviewedBy,
              updatedAt: now,
            }
          : w
      ),
      equipment:
        status === 'Completed'
          ? s.equipment.map((e) =>
              e.id === existing.equipmentAssetId ? { ...e, status: 'Logged Active', updatedAt: now } : e
            )
          : s.equipment,
      auditLogs: [
        makeAudit(s, 'equipment', 'WORK_ORDER_UPDATED', existing.refCode, `Ticket ${existing.refCode} moved to ${status}.`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Ticket ${existing.refCode} → ${status}` });
    return { ok: true, id, refCode: existing.refCode };
  },

  createSupplyItem: (input) => {
    const state = get();
    if (!input.sku.trim() || !input.name.trim()) {
      return { ok: false, error: 'SKU and item name are required.' };
    }
    if (input.stockQty < 0) {
      return { ok: false, error: 'Stock quantity cannot be negative.' };
    }
    if (state.supplies.some((s) => !s.archived && s.sku.toLowerCase() === input.sku.trim().toLowerCase() && s.branchId === input.branchId)) {
      return { ok: false, error: `SKU "${input.sku}" already exists in this branch.` };
    }
    const refCode = nextRefCode(state.settings.numberingPrefixes.supply, state.supplies.map((s) => s.refCode));
    const id = uid('sp');
    const now = nowISO();
    const item: SupplyItem = {
      ...input,
      id,
      refCode,
      status: deriveSupplyStatus({ ...input, archived: false }),
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      supplies: [item, ...s.supplies],
      auditLogs: [
        makeAudit(s, 'supplies', 'SUPPLY_CREATED', refCode, `Added SKU ${input.sku} (${input.stockQty} ${input.unit}).`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Supply ${refCode} added` });
    return { ok: true, id, refCode };
  },

  recordSupplyMovement: (input) => {
    const state = get();
    const item = state.supplies.find((s) => s.id === input.supplyItemId);
    if (!item) return { ok: false, error: 'Supply item not found.' };
    if (input.issuedQty < 0 || input.returnedQty < 0) {
      return { ok: false, error: 'Quantities cannot be negative.' };
    }
    if (input.movementType === 'Issued to Visit' && input.returnedQty > input.issuedQty) {
      return { ok: false, error: 'Returned quantity cannot exceed issued quantity for an issue log.' };
    }
    const netDelta =
      input.movementType === 'Receipt'
        ? input.returnedQty || input.issuedQty
        : input.returnedQty - input.issuedQty;
    const nextStock = item.stockQty + netDelta;
    if (nextStock < 0) {
      return {
        ok: false,
        error: `Insufficient stock: available ${item.stockQty} ${item.unit}, attempted net change ${netDelta}. Negative inventory is blocked.`,
      };
    }
    const visit = input.visitId ? state.visits.find((v) => v.id === input.visitId) : undefined;
    const refCode = nextRefCode('MOV', state.supplyMovements.map((m) => m.refCode));
    const actor = getActor(state);
    const movement: SupplyMovement = {
      id: uid('sm'),
      refCode,
      branchId: item.branchId,
      supplyItemId: item.id,
      sku: item.sku,
      batch: item.batch,
      movementType: input.movementType,
      issuedQty: input.issuedQty,
      returnedQty: input.returnedQty,
      netDelta,
      visitId: visit?.id,
      visitRef: visit?.refCode,
      checklistResult: input.checklistResult,
      notes: input.notes,
      recordedBy: actor.name,
      recordedAt: nowISO(),
    };
    const nextStatus = deriveSupplyStatus({ ...item, stockQty: nextStock });
    set((s) => ({
      supplyMovements: [movement, ...s.supplyMovements],
      supplies: s.supplies.map((sp) =>
        sp.id === item.id ? { ...sp, stockQty: nextStock, status: nextStatus, updatedAt: nowISO() } : sp
      ),
      auditLogs: [
        makeAudit(s, 'supplies', 'STOCK_MOVEMENT', refCode, `${input.movementType} on ${item.sku}: net ${netDelta >= 0 ? '+' : ''}${netDelta} ${item.unit}.`, item.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Movement ${refCode} recorded`, description: `Updated stock: ${nextStock} ${item.unit}.` });
    return { ok: true, id: movement.id, refCode };
  },

  createInvoice: (input) => {
    const state = get();
    const contract = state.contracts.find((c) => c.id === input.contractId);
    if (!contract) return { ok: false, error: 'Valid contract is required.' };
    const pool = state.pools.find((p) => p.id === contract.poolId);
    const customer = pool ? state.customers.find((c) => c.id === pool.customerId) : undefined;
    if (!pool) return { ok: false, error: 'Linked pool not found.' };

    // Prevent duplicate invoice for same contract & period
    const duplicate = state.invoices.find(
      (i) =>
        !i.archived &&
        i.status !== 'Void / Reversed' &&
        i.contractId === contract.id &&
        i.periodLabel.toLowerCase() === input.periodLabel.trim().toLowerCase()
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Duplicate invoice blocked: ${duplicate.refCode} already exists for ${contract.refCode} (${input.periodLabel}).`,
      };
    }

    if (input.lineItems.length === 0) {
      return { ok: false, error: 'At least one invoice line item is required.' };
    }

    const totals = calculateInvoiceTotals({
      lineItems: input.lineItems,
      discountAmount: input.discountAmount,
      taxRatePercent: input.taxRatePercent,
      depositAmount: input.depositAmount,
      paidAmount: 0,
    });

    const refCode = nextRefCode(state.settings.numberingPrefixes.invoice, state.invoices.map((i) => i.refCode));
    const id = uid('inv');
    const now = nowISO();
    const actor = getActor(state);
    const invoice: InvoiceRecord = {
      id,
      refCode,
      branchId: contract.branchId,
      contractId: contract.id,
      contractRef: contract.refCode,
      poolId: pool.id,
      poolRef: pool.refCode,
      customerName: customer?.name ?? pool.customerName,
      customerGstinPlaceholder: customer?.gstinDemoPlaceholder,
      periodLabel: input.periodLabel,
      visitsCount: input.visitsCount,
      lineItems: input.lineItems.map((li) => ({ ...li, amount: roundMoney(li.qty * li.rate) })),
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      extrasAmount: totals.extrasAmount,
      taxLabel: state.settings.defaultTaxLabel,
      taxRatePercent: input.taxRatePercent,
      taxAmount: totals.taxAmount,
      depositAmount: totals.depositAmount,
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      outstandingAmount: totals.totalAmount,
      issueDate: todayISO(),
      dueDate: input.dueDate,
      renewalDate: contract.renewalDate,
      reminderStatus: 'Not Sent',
      status: input.postImmediately ? 'Posted' : 'Draft',
      approvedBy: input.postImmediately ? actor.name : undefined,
      notes: input.notes,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    set((s) => ({
      invoices: [invoice, ...s.invoices],
      auditLogs: [
        makeAudit(s, 'billing', 'INVOICE_CREATED', refCode, `Created demo invoice ${refCode} (${input.periodLabel}) for ${pool.refCode}.`, contract.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Invoice ${refCode} created`, description: `Status: ${invoice.status}` });
    return { ok: true, id, refCode };
  },

  postInvoice: (id) => {
    const state = get();
    const existing = state.invoices.find((i) => i.id === id);
    if (!existing) return { ok: false, error: 'Invoice not found.' };
    if (existing.status !== 'Draft') return { ok: false, error: 'Only draft invoices can be posted.' };
    const actor = getActor(state);
    set((s) => ({
      invoices: s.invoices.map((i) =>
        i.id === id ? { ...i, status: 'Posted', approvedBy: actor.name, updatedAt: nowISO() } : i
      ),
      auditLogs: [
        makeAudit(s, 'billing', 'INVOICE_POSTED', existing.refCode, `Posted demo invoice ${existing.refCode}.`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Invoice ${existing.refCode} posted` });
    return { ok: true, id, refCode: existing.refCode };
  },

  recordPayment: (input) => {
    const state = get();
    const inv = state.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) return { ok: false, error: 'Invoice not found.' };
    if (inv.status === 'Void / Reversed') return { ok: false, error: 'Cannot record payment on a voided invoice.' };
    if (input.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
    if (input.amount > inv.outstandingAmount + 0.01) {
      return { ok: false, error: `Amount exceeds outstanding balance of ${inv.outstandingAmount.toFixed(2)}.` };
    }
    const refCode = nextRefCode('PAY', state.payments.map((p) => p.refCode));
    const actor = getActor(state);
    const payment: PaymentRecord = {
      id: uid('pay'),
      refCode,
      invoiceId: inv.id,
      amount: roundMoney(input.amount),
      date: input.date,
      mode: input.mode,
      referencePlaceholder: input.referencePlaceholder,
      recordedBy: actor.name,
      note: input.note,
    };
    const nextPaid = roundMoney(inv.paidAmount + payment.amount);
    const nextOutstanding = roundMoney(Math.max(0, inv.totalAmount - nextPaid));
    const nextStatus: InvoiceRecord['status'] = nextOutstanding <= 0.01 ? 'Paid' : 'Partially Paid';

    set((s) => ({
      payments: [payment, ...s.payments],
      invoices: s.invoices.map((i) =>
        i.id === inv.id
          ? { ...i, paidAmount: nextPaid, outstandingAmount: nextOutstanding, status: nextStatus, updatedAt: nowISO() }
          : i
      ),
      auditLogs: [
        makeAudit(s, 'billing', 'PAYMENT_RECORDED', inv.refCode, `Recorded demo payment ${refCode} of ₹${payment.amount.toFixed(2)} (${input.mode}).`, inv.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Payment ${refCode} recorded`, description: `Invoice ${inv.refCode} is now ${nextStatus}.` });
    return { ok: true, id: payment.id, refCode };
  },

  voidInvoice: (id, reason) => {
    const state = get();
    const inv = state.invoices.find((i) => i.id === id);
    if (!inv) return { ok: false, error: 'Invoice not found.' };
    if (!reason.trim()) return { ok: false, error: 'A reversal reason is required.' };
    set((s) => ({
      invoices: s.invoices.map((i) =>
        i.id === id
          ? { ...i, status: 'Void / Reversed', voidReason: reason.trim(), outstandingAmount: 0, updatedAt: nowISO() }
          : i
      ),
      auditLogs: [
        makeAudit(s, 'billing', 'INVOICE_VOIDED', inv.refCode, `Voided/reversed invoice ${inv.refCode}.`, inv.branchId, reason),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'warning', title: `Invoice ${inv.refCode} voided`, description: 'Reversal logged in audit history.' });
    return { ok: true, id, refCode: inv.refCode };
  },

  updateInvoiceReminder: (id, reminderStatus) => {
    const inv = get().invoices.find((i) => i.id === id);
    if (!inv) return { ok: false, error: 'Invoice not found.' };
    set((s) => ({
      invoices: s.invoices.map((i) =>
        i.id === id ? { ...i, reminderStatus, updatedAt: nowISO() } : i
      ),
    }));
    persist(get);
    return { ok: true, id, refCode: inv.refCode };
  },

  createCommDraft: (input) => {
    const state = get();
    if (!input.recipientAlias.trim() || !input.message.trim()) {
      return { ok: false, error: 'Recipient alias and message content are required.' };
    }
    const refCode = nextRefCode('MSG', state.commDrafts.map((m) => m.refCode));
    const now = nowISO();
    const draft: CommDraft = {
      ...input,
      id: uid('cm'),
      refCode,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      commDrafts: [draft, ...s.commDrafts],
      auditLogs: [
        makeAudit(s, 'communications', 'DRAFT_CREATED', refCode, `Created ${input.channel} draft for ${input.recipientAlias}.`, input.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'success', title: `Draft ${refCode} saved`, description: 'Local record only — nothing sent externally.' });
    return { ok: true, id: draft.id, refCode };
  },

  updateCommDraftStatus: (id, status, message) => {
    const existing = get().commDrafts.find((m) => m.id === id);
    if (!existing) return { ok: false, error: 'Draft not found.' };
    set((s) => ({
      commDrafts: s.commDrafts.map((m) =>
        m.id === id ? { ...m, status, message: message ?? m.message, updatedAt: nowISO() } : m
      ),
      auditLogs: [
        makeAudit(s, 'communications', 'DRAFT_STATUS', existing.refCode, `Marked ${existing.refCode} as ${status} (simulated local record).`, existing.branchId),
        ...s.auditLogs,
      ],
    }));
    persist(get);
    get().pushToast({ tone: 'info', title: `${existing.refCode} → ${status}` });
    return { ok: true, id, refCode: existing.refCode };
  },

  restoreFromJson: (rawJson) => {
    const result = poolCareRepository.validateBackup(rawJson);
    if (!result.ok || !result.data) {
      return { ok: false, errors: result.errors };
    }
    poolCareRepository.save(result.data);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', result.data.settings.theme === 'dark');
    }
    set(() => ({
      ...result.data!,
      toasts: [],
    }));
    get().pushToast({ tone: 'success', title: 'Backup restored', description: 'Validated snapshot loaded into local browser storage.' });
    return { ok: true, errors: [] };
  },

  resetDemoData: () => {
    const fresh = poolCareRepository.reset();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', fresh.settings.theme === 'dark');
    }
    set(() => ({
      ...fresh,
      toasts: [],
    }));
    get().pushToast({ tone: 'info', title: 'Demo data reset', description: 'Initial synthetic fixtures restored.' });
  },
}));
