import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { restoreSession } from '@/lib/api/client';
import {
  clearSession,
  setSessionStatus,
} from '@/lib/auth/session-store';
import { useSession } from '@/lib/auth/use-session';
import { getSafeRedirect } from '@/lib/auth/redirect';
export { getSafeRedirect } from '@/lib/auth/redirect';

export function SessionLoadingPage() {
  const [isTakingLonger, setIsTakingLonger] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const timeout = window.setTimeout(() => setIsTakingLonger(true), 10_000);
    return () => window.clearTimeout(timeout);
  }, []);

  function signInAgain() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="space-y-3 text-center">
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          Restoring your session…
        </p>
        {isTakingLonger && (
          <>
            <p className="text-sm text-muted-foreground">
              This is taking longer than expected
            </p>
            <Button onClick={signInAgain} type="button">
              Sign in again
            </Button>
          </>
        )}
      </div>
    </main>
  );
}

export function SessionUnavailablePage() {
  const navigate = useNavigate();

  async function tryAgain() {
    setSessionStatus('loading');
    await restoreSession();
  }

  function signInAgain() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-sm text-muted-foreground">We couldn't reach the server</p>
      <div className="flex gap-3">
        <Button onClick={() => void tryAgain()} type="button">
          Try again
        </Button>
        <Button onClick={signInAgain} type="button" variant="outline">
          Sign in again
        </Button>
      </div>
    </main>
  );
}

export function ProtectedLayout() {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') {
    return <SessionLoadingPage />;
  }

  if (status === 'unavailable') {
    return <SessionUnavailablePage />;
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function PublicAuthLayout() {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') {
    return <SessionLoadingPage />;
  }

  if (status === 'unavailable') {
    return <SessionUnavailablePage />;
  }

  if (status === 'authenticated') {
    return <Navigate to={getSafeRedirect(location.state)} replace />;
  }

  return <Outlet />;
}
