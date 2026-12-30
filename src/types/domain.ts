export type SchemaVersion = 1;

export type DemoRoleId =
  | 'super_admin'
  | 'business_admin'
  | 'owner'
  | 'scheduler'
  | 'technician'
  | 'inventory_clerk'
  | 'supervisor'
  | 'employee';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'archive'
  | 'approve'
  | 'review'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'pools'
  | 'contracts'
  | 'readings'
  | 'equipment'
  | 'supplies'
  | 'billing'
  | 'assistant'
  | 'communications'
  | 'reports'
  | 'settings';

export interface RoleDefinition {
  id: DemoRoleId;
  label: string;
  description: string;
  baseGroup: 'Super Admin' | 'Business Admin' | 'Employee';
  permissions: Record<ModuleKey, PermissionAction[]>;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  region: string;
  addressLabel: string;
  contactAlias: string;
  phonePlaceholder: string;
  workingHours: string;
  active: boolean;
}

export interface StaffMember {
  id: string;
  code: string;
  name: string;
  roleId: DemoRoleId;
  branchId: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  active: boolean;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactAlias: string;
  siteLabel: string;
  branchId: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  gstinDemoPlaceholder?: string;
  active: boolean;
}

export type PoolTypeLabel =
  | 'Residential Villa'
  | 'Apartment Complex'
  | 'Clubhouse'
  | 'Boutique Hotel'
  | 'Training Lap Pool'
  | 'Kids Splash Pool';

export type PoolStatus = 'Active' | 'Paused' | 'Onboarding' | 'Archived';

export interface PoolProfile {
  id: string;
  refCode: string;
  branchId: string;
  customerId: string;
  customerName: string;
  site: string;
  poolIdLabel: string;
  typeLabel: PoolTypeLabel;
  volumeValue: number;
  volumeUnit: 'litres' | 'kilolitres';
  dimensionsLabel: string;
  equipmentRefs: string[];
  accessSlot: string;
  status: PoolStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ServiceFrequency = 'Weekly' | 'Twice Weekly' | 'Bi-Weekly' | 'Monthly';
export type ContractStatus = 'Draft' | 'Active' | 'Renewal Due' | 'On Hold' | 'Cancelled' | 'Expired';
export type VisitStatus =
  | 'Scheduled'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Overdue'
  | 'Cancelled'
  | 'Exception';

export interface ServiceContract {
  id: string;
  refCode: string;
  branchId: string;
  poolId: string;
  poolRef: string;
  packageName: string;
  serviceFrequency: ServiceFrequency;
  startDate: string;
  endDate: string;
  renewalDate: string;
  monthlyFee: number;
  assignedStaffId: string;
  assignedStaffName: string;
  status: ContractStatus;
  preferredDay: string;
  preferredWindow: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VisitRecord {
  id: string;
  refCode: string;
  branchId: string;
  contractId: string;
  contractRef: string;
  poolId: string;
  poolRef: string;
  scheduledDate: string;
  timeSlot: string;
  assignedStaffId: string;
  assignedStaffName: string;
  status: VisitStatus;
  checklistResult: 'Pending' | 'Recorded Complete' | 'Partial — Note Attached' | 'Follow-up Flagged';
  summaryNote: string;
  overlapOverride?: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReadingReviewStatus = 'Pending Review' | 'Within Band' | 'Exception Logged' | 'Reviewed';

export interface WaterReading {
  id: string;
  refCode: string;
  branchId: string;
  poolId: string;
  poolRef: string;
  visitId?: string;
  visitRef?: string;
  recordedAt: string;
  parameterLabel: string;
  enteredValue: number;
  unit: string;
  bandMin: number;
  bandMax: number;
  bandLabel: string;
  observation: string;
  reviewerId?: string;
  reviewerName?: string;
  reviewNote?: string;
  status: ReadingReviewStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type EquipmentStatus = 'Logged Active' | 'Issue Reported' | 'Under Review' | 'Demo Hold' | 'Retired';
export type WorkOrderStatus = 'Open' | 'Assigned' | 'In Review' | 'Completed' | 'Cancelled';

export interface EquipmentAsset {
  id: string;
  refCode: string;
  branchId: string;
  poolId: string;
  poolRef: string;
  equipmentIdLabel: string;
  modelLabel: string;
  categoryLabel: string;
  serialPlaceholder: string;
  installedDateLabel: string;
  status: EquipmentStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkOrder {
  id: string;
  refCode: string;
  branchId: string;
  poolId: string;
  poolRef: string;
  equipmentAssetId: string;
  equipmentIdLabel: string;
  modelLabel: string;
  reportedIssue: string;
  visitId?: string;
  visitRef?: string;
  technicianId: string;
  technicianName: string;
  status: WorkOrderStatus;
  priority: 'Low' | 'Normal' | 'High';
  observation: string;
  completionNote: string;
  completedAt?: string;
  reviewedBy?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplyItem {
  id: string;
  refCode: string;
  branchId: string;
  sku: string;
  name: string;
  category: string;
  batch: string;
  stockQty: number;
  unit: string;
  reorderLevel: number;
  expiryDate: string;
  unitCost: number;
  status: 'In Stock' | 'Low Stock' | 'Expiring Soon' | 'Archived';
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType = 'Receipt' | 'Issued to Visit' | 'Returned from Visit' | 'Adjustment';

export interface SupplyMovement {
  id: string;
  refCode: string;
  branchId: string;
  supplyItemId: string;
  sku: string;
  batch: string;
  movementType: StockMovementType;
  issuedQty: number;
  returnedQty: number;
  netDelta: number;
  visitId?: string;
  visitRef?: string;
  checklistResult: string;
  notes: string;
  recordedBy: string;
  recordedAt: string;
}

export type InvoiceStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Void / Reversed';
export type ReminderStatus = 'Not Sent' | 'Draft Ready' | 'Simulated Sent' | 'Follow-up Due';

export interface InvoiceLineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
  amount: number;
  kind: 'subscription' | 'visit' | 'extra' | 'supply';
}

export interface PaymentRecord {
  id: string;
  refCode: string;
  invoiceId: string;
  amount: number;
  date: string;
  mode: 'UPI (Demo)' | 'Bank Transfer (Demo)' | 'Cash (Demo)' | 'Cheque (Demo)';
  referencePlaceholder: string;
  recordedBy: string;
  note: string;
}

export interface InvoiceRecord {
  id: string;
  refCode: string;
  branchId: string;
  contractId: string;
  contractRef: string;
  poolId: string;
  poolRef: string;
  customerName: string;
  customerGstinPlaceholder?: string;
  periodLabel: string;
  visitsCount: number;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountAmount: number;
  extrasAmount: number;
  taxLabel: string;
  taxRatePercent: number;
  taxAmount: number;
  depositAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  issueDate: string;
  dueDate: string;
  renewalDate: string;
  reminderStatus: ReminderStatus;
  status: InvoiceStatus;
  voidReason?: string;
  approvedBy?: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommDraft {
  id: string;
  refCode: string;
  branchId: string;
  channel: 'WhatsApp Notification Demo' | 'Local Reminder';
  eventType: 'Visit Scheduled' | 'Overdue Alert' | 'Reading Exception' | 'Renewal Reminder' | 'Invoice Notice' | 'Follow-up';
  recipientAlias: string;
  relatedRef?: string;
  relatedRoute?: string;
  message: string;
  status: 'Draft' | 'Simulated Sent' | 'Archived';
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: DemoRoleId;
  branchId: string;
  module: ModuleKey | 'system';
  action: string;
  entityRef: string;
  summary: string;
  reason?: string;
}

export interface AppSettings {
  companyName: string;
  productLabel: string;
  tagline: string;
  gstinDemoPlaceholder: string;
  defaultTaxLabel: string;
  defaultTaxRatePercent: number;
  currencyCode: 'INR';
  currencySymbol: '₹';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  workingHoursLabel: string;
  servicePackages: string[];
  parameterPresets: Array<{
    label: string;
    unit: string;
    bandMin: number;
    bandMax: number;
  }>;
  numberingPrefixes: {
    pool: string;
    contract: string;
    visit: string;
    reading: string;
    equipment: string;
    workOrder: string;
    supply: string;
    invoice: string;
  };
  theme: 'light' | 'dark';
  activeRoleId: DemoRoleId;
  activeBranchId: string; // 'ALL' or branch id
  invoiceFooterNote: string;
  notificationTemplates: Record<CommDraft['eventType'], string>;
}

export interface PoolCareStateData {
  schemaVersion: SchemaVersion;
  lastUpdatedAt: string;
  settings: AppSettings;
  branches: Branch[];
  staff: StaffMember[];
  customers: Customer[];
  pools: PoolProfile[];
  contracts: ServiceContract[];
  visits: VisitRecord[];
  readings: WaterReading[];
  equipment: EquipmentAsset[];
  workOrders: WorkOrder[];
  supplies: SupplyItem[];
  supplyMovements: SupplyMovement[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  commDrafts: CommDraft[];
  auditLogs: AuditLogEntry[];
}
