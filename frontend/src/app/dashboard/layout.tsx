import type { ReactNode } from 'react';
import { PageAccessGate } from '@/components/auth/PageAccessGate';

export default function DashboardRootLayout({ children }: { children: ReactNode }) {
  return <PageAccessGate>{children}</PageAccessGate>;
}
