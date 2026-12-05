import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { ColdStartIndicator } from '@/app/cold-start-indicator';
import '@/lib/auth/session-cache';
import { restoreSession } from '@/lib/api/client';
import { queryClient } from '@/lib/query-client';
import { getRefreshToken, setSessionStatus } from '@/lib/auth/session-store';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionBootstrap>
        {children}
        <ColdStartIndicator />
      </SessionBootstrap>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}

function SessionBootstrap({ children }: { children: ReactNode }) {
  useEffect(() => {
    let cancelled = false;
    if (!getRefreshToken()) {
      setSessionStatus('unauthenticated');
      return;
    }

    void restoreSession().then((status) => {
      if (!cancelled) {
        setSessionStatus(status);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return children;
}