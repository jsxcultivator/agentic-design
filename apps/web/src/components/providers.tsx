'use client';

import type { ReactNode } from 'react';
import { ConnectionProvider } from '@/lib/connection';
import { ToastProvider } from './toast';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ConnectionProvider>
      <ToastProvider>{children}</ToastProvider>
    </ConnectionProvider>
  );
}
