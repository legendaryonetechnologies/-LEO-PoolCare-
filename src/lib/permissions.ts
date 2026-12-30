import type { DemoRoleId, ModuleKey, PermissionAction, RoleDefinition } from '@/types/domain';

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'archive',
  'approve',
  'review',
  'export',
  'configure',
];

const VIEW_ONLY: PermissionAction[] = ['view'];
const VIEW_EXPORT: PermissionAction[] = ['view', 'export'];

function makeFull(): Record<ModuleKey, PermissionAction[]> {
  return {
    dashboard: [...VIEW_EXPORT],
    pools: [...ALL_ACTIONS],
    contracts: [...ALL_ACTIONS],
    readings: [...ALL_ACTIONS],
    equipment: [...ALL_ACTIONS],
    supplies: [...ALL_ACTIONS],
    billing: [...ALL_ACTIONS],
    assistant: [...VIEW_ONLY],
    communications: [...ALL_ACTIONS],
    reports: [...VIEW_EXPORT, 'configure'],
    settings: [...ALL_ACTIONS],
  };
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    baseGroup: 'Super Admin',
    description: 'Full cross-branch demo access, configuration, backup/restore and approvals.',
    permissions: makeFull(),
  },
  {
    id: 'business_admin',
    label: 'Business Admin',
    baseGroup: 'Business Admin',
    description: 'Operational and billing administration across assigned demo branches.',
    permissions: {
      ...makeFull(),
      settings: ['view', 'edit', 'configure', 'export'],
    },
  },
  {
    id: 'owner',
    label: 'Service Company Owner',
    baseGroup: 'Business Admin',
    description: 'High-level performance, renewals, approvals, billing review and reports.',
    permissions: {
      dashboard: ['view', 'export'],
      pools: ['view', 'create', 'edit', 'archive', 'export'],
      contracts: ['view', 'create', 'edit', 'approve', 'export'],
      readings: ['view', 'review', 'approve', 'export'],
      equipment: ['view', 'approve', 'review', 'export'],
      supplies: ['view', 'approve', 'export'],
      billing: ['view', 'create', 'edit', 'approve', 'review', 'export'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit'],
      reports: ['view', 'export'],
      settings: ['view', 'configure', 'edit'],
    },
  },
  {
    id: 'scheduler',
    label: 'Scheduler',
    baseGroup: 'Employee',
    description: 'Manages pool profiles, service contracts, visit calendar and local reminders.',
    permissions: {
      dashboard: ['view'],
      pools: ['view', 'create', 'edit'],
      contracts: ['view', 'create', 'edit', 'archive', 'export'],
      readings: ['view'],
      equipment: ['view', 'create'],
      supplies: ['view'],
      billing: ['view'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit'],
      reports: ['view', 'export'],
      settings: ['view'],
    },
  },
  {
    id: 'technician',
    label: 'Technician Demo',
    baseGroup: 'Employee',
    description: 'Records visits, fictional water readings, equipment observations and supply usage.',
    permissions: {
      dashboard: ['view'],
      pools: ['view'],
      contracts: ['view', 'edit'],
      readings: ['view', 'create', 'edit'],
      equipment: ['view', 'create', 'edit'],
      supplies: ['view', 'create'],
      billing: [],
      assistant: ['view'],
      communications: ['view', 'create'],
      reports: [],
      settings: [],
    },
  },
  {
    id: 'inventory_clerk',
    label: 'Inventory Clerk',
    baseGroup: 'Employee',
    description: 'Maintains supply SKUs, batches, expiries, issue/return movements and checklists.',
    permissions: {
      dashboard: ['view'],
      pools: ['view'],
      contracts: ['view'],
      readings: [],
      equipment: ['view'],
      supplies: ['view', 'create', 'edit', 'archive', 'export'],
      billing: ['view'],
      assistant: ['view'],
      communications: ['view'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
  {
    id: 'supervisor',
    label: 'Supervisor',
    baseGroup: 'Business Admin',
    description: 'Reviews recorded reading exceptions, work orders, checklists and visit compliance.',
    permissions: {
      dashboard: ['view', 'export'],
      pools: ['view', 'edit'],
      contracts: ['view', 'edit', 'approve', 'export'],
      readings: ['view', 'create', 'edit', 'review', 'approve', 'export'],
      equipment: ['view', 'create', 'edit', 'review', 'approve', 'export'],
      supplies: ['view', 'review', 'approve', 'export'],
      billing: ['view', 'review'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit'],
      reports: ['view', 'export'],
      settings: ['view'],
    },
  },
  {
    id: 'employee',
    label: 'Employee (Read-Only)',
    baseGroup: 'Employee',
    description: 'General view-only demo access to daily operations without billing or settings.',
    permissions: {
      dashboard: ['view'],
      pools: ['view'],
      contracts: ['view'],
      readings: ['view'],
      equipment: ['view'],
      supplies: ['view'],
      billing: [],
      assistant: ['view'],
      communications: ['view'],
      reports: ['view'],
      settings: [],
    },
  },
];

export function getRoleDefinition(roleId: DemoRoleId): RoleDefinition {
  return ROLE_DEFINITIONS.find((r) => r.id === roleId) ?? ROLE_DEFINITIONS[0];
}

export function canAccess(
  roleId: DemoRoleId,
  moduleKey: ModuleKey,
  action: PermissionAction = 'view'
): boolean {
  const role = getRoleDefinition(roleId);
  return role.permissions[moduleKey]?.includes(action) ?? false;
}
