import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSession,
  getSession,
  setSessionStatus,
  setSessionTokens,
} from '@/lib/auth/session-store';
import { restoreSession } from '@/lib/api/client';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

function response(status: number, body?: unknown, headers?: HeadersInit): Response {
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

const validTokens = {
  accessToken: 'new-access',
  refreshToken: 'new-refresh',
  expiresIn: 900,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  clearSession();
  setSessionTokens('expired-access', 'refresh-token');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearSession();
});

describe('restoreSession refresh outcomes', () => {
  it('authenticates after a valid 200 response and rotates the stored tokens', async () => {
    const fetchMock = mockFetch(async () => response(200, validTokens));

    await expect(restoreSession()).resolves.toBe('authenticated');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(getSession()).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      status: 'authenticated',
    });
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
      'new-refresh',
    );
  });

  it.each([
    ['non-JSON 200', new Response('<html>proxy failure</html>', { status: 200 })],
    ['200 missing token fields', response(200, { accessToken: 'partial' })],
  ])('retries %s within the budget then becomes unavailable', async (_label, result) => {
    const fetchMock = mockFetch(async () => result);
    const restore = restoreSession();

    await vi.advanceTimersByTimeAsync(60_000);
    await expect(restore).resolves.toBe('unavailable');

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(getSession().refreshToken).toBe('refresh-token');
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
      'refresh-token',
    );
  });

  it.each([400, 401])(
    'clears storage and becomes unauthenticated after %i',
    async (status) => {
      const fetchMock = mockFetch(async () => response(status));

      await expect(restoreSession()).resolves.toBe('unauthenticated');

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(getSession()).toEqual({
        accessToken: null,
        refreshToken: null,
        status: 'unauthenticated',
      });
      expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBeNull();
    },
  );

  it.each([403, 404, 408])(
    'does not retry or clear storage for status %i',
    async (status) => {
      const fetchMock = mockFetch(async () => response(status));

      await expect(restoreSession()).resolves.toBe('unavailable');

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(getSession().refreshToken).toBe('refresh-token');
      expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
        'refresh-token',
      );
    },
  );

  it.each([
    ['429 without Retry-After', response(429), 2_000],
    ['429 with Retry-After', response(429, undefined, { 'Retry-After': '20' }), 10_000],
  ])('honors the capped retry delay for %s', async (_label, firstResponse, waitMs) => {
    let calls = 0;
    const fetchMock = mockFetch(async () => {
      calls += 1;
      return calls === 1 ? firstResponse : response(200, validTokens);
    });
    const restore = restoreSession();

    await vi.advanceTimersByTimeAsync(waitMs - 1);
    expect(fetchMock).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    await expect(restore).resolves.toBe('authenticated');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([500, 502])(
    'retries temporary status %i no more than three times',
    async (status) => {
      const fetchMock = mockFetch(async () => response(status));
      const restore = restoreSession();

      await vi.advanceTimersByTimeAsync(60_000);
      await expect(restore).resolves.toBe('unavailable');

      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(getSession().refreshToken).toBe('refresh-token');
      expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
        'refresh-token',
      );
    },
  );

  it('retries network TypeErrors no more than three times', async () => {
    const fetchMock = mockFetch(async () => {
      throw new TypeError('Network failure');
    });
    const restore = restoreSession();

    await vi.advanceTimersByTimeAsync(60_000);
    await expect(restore).resolves.toBe('unavailable');

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(getSession().refreshToken).toBe('refresh-token');
  });

  it('shares concurrent restore attempts', async () => {
    let release!: (value: Response) => void;
    const fetchMock = mockFetch(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const first = restoreSession();
    const second = restoreSession();
    expect(second).toBe(first);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledOnce();

    release(response(200, validTokens));
    await expect(Promise.all([first, second])).resolves.toEqual([
      'authenticated',
      'authenticated',
    ]);
  });

  it('retries once with a refresh token rotated by another tab before clearing', async () => {
    const submittedTokens: string[] = [];
    const fetchMock = mockFetch(async (request) => {
      submittedTokens.push(
        ((await request.json()) as { refreshToken: string }).refreshToken,
      );
      if (submittedTokens.length === 1) {
        window.localStorage.setItem(
          'trackmymoney.refreshToken',
          'rotated-in-another-tab',
        );
        return response(401);
      }
      return response(200, validTokens);
    });

    await expect(restoreSession()).resolves.toBe('authenticated');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(submittedTokens).toEqual([
      'refresh-token',
      'rotated-in-another-tab',
    ]);
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
      'new-refresh',
    );
  });

  it('leaves a never-resolving request in loading without retrying', async () => {
    const fetchMock = mockFetch(() => new Promise(() => {}));
    setSessionStatus('loading');
    void restoreSession();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(getSession().status).toBe('loading');
    expect(window.localStorage.getItem('trackmymoney.refreshToken')).toBe(
      'refresh-token',
    );
  });

  it('normalizes a trailing slash in VITE_API_URL for the refresh request', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.test///');
    vi.resetModules();

    const store = await import('@/lib/auth/session-store');
    store.setSessionTokens('expired-access', 'refresh-token');
    const { restoreSession } = await import('@/lib/api/client');
    const fetchMock = mockFetch(async () => response(200, validTokens));

    await expect(restoreSession()).resolves.toBe('authenticated');

    const requestedUrl = String(fetchMock.mock.calls[0][0]);
    expect(requestedUrl).toBe('https://api.example.test/auth/refresh');
    expect(requestedUrl).not.toContain('//auth/refresh');
  });
});
