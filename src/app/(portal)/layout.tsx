import React from 'react';
import { PortalProvider } from '@/components/PortalContext';

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalProvider>{children}</PortalProvider>;
}
