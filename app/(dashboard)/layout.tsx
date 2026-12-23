import type { ReactNode } from 'react';
import { DashboardShellMain } from '../_components/layout/DashboardShellMain';
import { WorkspaceProvider } from '../_components/phase1/WorkspaceContext';

export default function DashboardGroupLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <DashboardShellMain>{children}</DashboardShellMain>
    </WorkspaceProvider>
  );
}
