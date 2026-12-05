import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedLayout, PublicAuthLayout } from '@/app/session-guards';
import { Providers } from '@/app/providers';
import { LoginPage } from '@/pages/login-page';
import { api } from '@/lib/api/client';
import {
  clearSession,
  getSession,
  setSessionStatus,
  setSessionTokens,
  type SessionStatus,
} from '@/lib/auth/session-store';
import { queryClient } from '@/lib/query-client';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

function response(
  status: number,
  body?: unknown,
  headers?: HeadersInit,
): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
  });
}

function mockFetch(handler: (request: Request) => Promise<Response>) {
  const fetchMock = vi.fn((input: FetchInput, init?: FetchInit) =>
    handler(new Request(input, init)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderApp() {
  return render(
    <Providers>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<ProtectedLayout />}>
            <Route path="/" element={<p>Private home</p>} />
          </Route>
          <Route element={<PublicAuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </Providers>,
  );
}

function ProtectedPage() {
  useEffect(() => {
    void api.GET('/auth/me');
  }, []);
  return <p>Private home</p>;
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  queryClient.clear();
  clearSession();
  setSessionTokens('expired-access', 'stale-refresh');
  setSessionStatus('loading');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSession();
  queryClient.clear();
});

describe('startup session restore', () => {
  const scenarios: Array<{
    label: string;
    request: () => Promise<Response>;
    status: SessionStatus;
    requestCount: number;
    storedToken: string | null;
  }> = [
    {
      label: '200 valid tokens',
      request: async () =>
        response(200, {
          accessToken: 'new-access',
          refreshToken: 'new-refresh',
          expiresIn: 900,
        }),
      status: 'authenticated',
      requestCount: 1,
      storedToken: 'new-refresh',
    },
    {
      label: '200 non-JSON body',
      request: async () => new Response('<html>proxy failure</html>', { status: 200 }),
      status: 'unavailable',
      requestCount: 4,
      storedToken: 'stale-refresh',
    },
    {
      label: '200 JSON missing fields',
      request: async () => response(200, { accessToken: 'partial' }),
      status: 'unavailable',
      requestCount: 4,
      storedToken: 'stale-refresh',
    },
    ...[400, 401].map((status) => ({
      label: String(status),
      request: async () => response(status),
      status: 'unauthenticated' as const,
      requestCount: 1,
      storedToken: null,
    })),
    ...[403, 404, 408].map((status) => ({
      label: String(status),
      request: async () => response(status),
      status: 'unavailable' as const,
      requestCount: 1,
      storedToken: 'stale-refresh',
    })),
    {
      label: '429 without Retry-After',
      request: async () => response(429),
      status: 'unavailable',
      requestCount: 4,
      storedToken: 'stale-refresh',
    },
    {
      label: '429 with capped Retry-After',
      request: async () => response(429, undefined, { 'Retry-After': '20' }),
      status: 'unavailable',
      requestCount: 4,
      storedToken: 'stale-refresh',
    },
    ...[500, 502].map((status) => ({
      label: String(status),
      request: async () => response(status),
      status: 'unavailable' as const,
      requestCount: 4,
      storedToken: 'stale-refresh',
    })),
    {
      label: 'network TypeError',
      request: async () => {
        throw new TypeError('Network failure');
      },
      status: 'unavailable',
      requestCount: 4,
      storedToken: 'stale-refresh',
    },
  ];

  it.each(scenarios)(
    'restores startup outcome $label to a terminal state',
    async ({ request, status, requestCount, storedToken }) => {
      const fetchMock = mockFetch(request);
      renderApp();

      await advance(60_000);

      expect(getSession().status).toBe(status);
      expect(fetchMock).toHaveBeenCalledTimes(requestCount);
      expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
        storedToken,
      );
      if (status === 'authenticated') {
        expect(screen.getByText('Private home')).toBeInTheDocument();
      } else if (status === 'unauthenticated') {
        expect(screen.getByText('Welcome back')).toBeInTheDocument();
      } else {
        expect(screen.getByText("We couldn't reach the server")).toBeInTheDocument();
      }
    },
  );

  it('shows login with an expiration notice after a stale token returns 401', async () => {
    const fetchMock = mockFetch(async () => response(401));
    renderApp();

    await advance(0);

    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session has expired. Please sign in again.',
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(getSession().status).toBe('unauthenticated');
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBeNull();
  });

  it('redirects after a normal-use refresh 401 and clears private query data', async () => {
    let refreshCalls = 0;
    mockFetch(async (request) => {
      if (new URL(request.url).pathname === '/auth/refresh') {
        refreshCalls += 1;
        return refreshCalls === 1
          ? response(200, {
              accessToken: 'new-access',
              refreshToken: 'new-refresh',
              expiresIn: 900,
            })
          : response(401);
      }
      return response(401);
    });
    queryClient.setQueryData(['private-data'], { balance: 5000 });
    render(
      <Providers>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<ProtectedLayout />}>
              <Route path="/" element={<ProtectedPage />} />
            </Route>
            <Route element={<PublicAuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Providers>,
    );

    await advance(0);

    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session has expired. Please sign in again.',
    );
    expect(queryClient.getQueryData(['private-data'])).toBeUndefined();
    expect(refreshCalls).toBe(2);
  });

  it('ends on unavailable after four temporary server failures', async () => {
    const fetchMock = mockFetch(async () => response(500));
    renderApp();

    await advance(60_000);

    expect(screen.getByText("We couldn't reach the server")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(getSession().status).toBe('unavailable');
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
      'stale-refresh',
    );
  });

  it('restarts the retry budget when Try again is selected', async () => {
    let calls = 0;
    const fetchMock = mockFetch(async () => {
      calls += 1;
      return calls <= 4
        ? response(500)
        : response(200, {
            accessToken: 'new-access',
            refreshToken: 'new-refresh',
            expiresIn: 900,
          });
    });
    renderApp();

    await advance(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await advance(0);

    expect(screen.getByText('Private home')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(getSession().status).toBe('authenticated');
  });

  it('clears the token and navigates to login from the unavailable page', async () => {
    mockFetch(async () => response(404));
    renderApp();
    await advance(0);

    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));

    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBeNull();
  });

  it('offers the loading escape after ten seconds for a pending request', async () => {
    const fetchMock = mockFetch(() => new Promise(() => {}));
    renderApp();

    await advance(10_000);

    expect(screen.getByText('Restoring your session…')).toBeInTheDocument();
    expect(
      screen.getByText('This is taking longer than expected'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
    await advance(50_000);
    expect(fetchMock).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));

    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBeNull();
  });
});
