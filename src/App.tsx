import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { PoolsPage } from '@/pages/PoolsPage';
import { ContractsCalendarPage } from '@/pages/ContractsCalendarPage';
import { ReadingsPage } from '@/pages/ReadingsPage';
import { EquipmentPage } from '@/pages/EquipmentPage';
import { SuppliesPage } from '@/pages/SuppliesPage';
import { BillingPage } from '@/pages/BillingPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { CommunicationsPage } from '@/pages/CommunicationsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { canAccess, getRoleDefinition } from '@/lib/permissions';
import type { ModuleKey } from '@/types/domain';
import { Card } from '@/components/ui/Primitives';

function RouteGuard({ moduleKey, children }: { moduleKey: ModuleKey; children: React.ReactNode }) {
  const roleId = usePoolCareStore((s) => s.settings.activeRoleId);
  if (!canAccess(roleId, moduleKey, 'view')) {
    const role = getRoleDefinition(roleId);
    return (
      <Card className="mx-auto mt-10 max-w-lg p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Restricted in Current Demo Role</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Your active demo role (<strong>{role.label}</strong>) does not include view permission for this module. Switch roles in the header to test other personas.
        </p>
      </Card>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/pools" element={<RouteGuard moduleKey="pools"><PoolsPage /></RouteGuard>} />
          <Route path="/contracts" element={<RouteGuard moduleKey="contracts"><ContractsCalendarPage /></RouteGuard>} />
          <Route path="/readings" element={<RouteGuard moduleKey="readings"><ReadingsPage /></RouteGuard>} />
          <Route path="/equipment" element={<RouteGuard moduleKey="equipment"><EquipmentPage /></RouteGuard>} />
          <Route path="/supplies" element={<RouteGuard moduleKey="supplies"><SuppliesPage /></RouteGuard>} />
          <Route path="/billing" element={<RouteGuard moduleKey="billing"><BillingPage /></RouteGuard>} />
          <Route path="/assistant" element={<RouteGuard moduleKey="assistant"><AssistantPage /></RouteGuard>} />
          <Route path="/communications" element={<RouteGuard moduleKey="communications"><CommunicationsPage /></RouteGuard>} />
          <Route path="/reports" element={<RouteGuard moduleKey="reports"><ReportsPage /></RouteGuard>} />
          <Route path="/settings" element={<RouteGuard moduleKey="settings"><SettingsPage /></RouteGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
