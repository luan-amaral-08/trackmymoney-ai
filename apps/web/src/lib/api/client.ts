import createClient from 'openapi-fetch';
import type { components, paths } from './schema';
import {
  clearSession,
  clearSessionWithNotice,
  getAccessToken,
  getRefreshToken,
  setSessionStatus,
  setSessionTokens,
  type SessionStatus,
} from '@/lib/auth/session-store';
import { trackApiRequest } from '@/lib/api/request-tracking';
import { normalizeBaseUrl } from './base-url';

export const API_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL);

type TokensResponse = components['schemas']['TokensResponseDto'];

let refreshPromise: Promise<TokensResponse | null> | undefined;
let refreshPromiseToken: string | undefined;
let restorePromise: Promise<SessionStatus> | undefined;

type RefreshAttempt =
  | { kind: 'success'; tokens: TokensResponse }
  | { kind: 'invalid' }
  | { kind: 'temporary'; retryAfterMs?: number }
  | { kind: 'unavailable' };

const MAX_REFRESH_RETRIES = 3;
const RETRY_BACKOFF_MS = [1_000, 2_000, 4_000];
const RETRY_JITTER_MS = 250;
const MAX_RETRY_AFTER_MS = 10_000;

const authEndpoints = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];
const REFRESH_LOCK_NAME = 'trackmymoney-refresh';

function isTokensResponse(value: unknown): value is TokensResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'accessToken' in value &&
    typeof value.accessToken === 'string' &&
    'refreshToken' in value &&
    typeof value.refreshToken === 'string' &&
    'expiresIn' in value &&
    typeof value.expiresIn === 'number'
    && Number.isFinite(value.expiresIn)
  );
}

function retryAfterMs(response: Response): number {
  const header = response.headers.get('Retry-After');
  if (!header) {
    return 2_000;
  }

  const seconds = Number(header);
  const milliseconds = Number.isFinite(seconds)
    ? seconds * 1_000
    : Date.parse(header) - Date.now();
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    return 2_000;
  }
  return Math.min(milliseconds, MAX_RETRY_AFTER_MS);
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(REFRESH_LOCK_NAME, task);
  }
  return task();
}

function isAuthEndpoint(request: Request): boolean {
  const { pathname } = new URL(request.url);
  return authEndpoints.some((endpoint) => pathname.endsWith(endpoint));
}

function withAccessToken(request: Request, accessToken: string | null): Request {
  if (!accessToken) {
    return request;
  }

  const headers = new Headers(request.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  return new Request(request, { headers });
}

async function requestRefresh(
  refreshToken: string,
): Promise<RefreshAttempt> {
  let response: Response;
  try {
    response = await trackApiRequest(() =>
      globalThis.fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }),
    );
  } catch {
    return { kind: 'temporary' };
  }

  if (response.status === 400 || response.status === 401) {
    return { kind: 'invalid' };
  }
  if (response.status === 429) {
    return { kind: 'temporary', retryAfterMs: retryAfterMs(response) };
  }
  if (response.status >= 500) {
    return { kind: 'temporary' };
  }
  if (response.status !== 200) {
    return { kind: 'unavailable' };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { kind: 'temporary' };
  }
  if (!isTokensResponse(payload)) {
    return { kind: 'temporary' };
  }

  return { kind: 'success', tokens: payload };
}

async function restoreWithRetry(): Promise<TokensResponse | null> {
  let refreshToken = getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  let retries = 0;
  let retriedWithNewerToken = false;
  while (true) {
    const outcome = await requestRefresh(refreshToken);
    if (outcome.kind === 'success') {
      if (getRefreshToken() !== refreshToken) {
        const latestRefreshToken = getRefreshToken();
        if (latestRefreshToken && !retriedWithNewerToken && retries < MAX_REFRESH_RETRIES) {
          refreshToken = latestRefreshToken;
          retriedWithNewerToken = true;
          retries += 1;
          continue;
        }
        if (!latestRefreshToken) {
          return outcome.tokens;
        }
        return null;
      }
      setSessionTokens(
        outcome.tokens.accessToken,
        outcome.tokens.refreshToken,
      );
      return outcome.tokens;
    }

    if (outcome.kind === 'invalid') {
      const latestRefreshToken = getRefreshToken();
      if (
        latestRefreshToken &&
        latestRefreshToken !== refreshToken &&
        !retriedWithNewerToken &&
        retries < MAX_REFRESH_RETRIES
      ) {
        refreshToken = latestRefreshToken;
        retriedWithNewerToken = true;
        retries += 1;
        continue;
      }
      if (latestRefreshToken === refreshToken) {
        clearSessionWithNotice(true);
      }
      return null;
    }

    if (outcome.kind === 'unavailable') {
      return null;
    }

    if (retries === MAX_REFRESH_RETRIES) {
      return null;
    }

    const waitMs =
      outcome.retryAfterMs ??
      RETRY_BACKOFF_MS[retries] + Math.floor(Math.random() * RETRY_JITTER_MS);
    retries += 1;
    await delay(waitMs);

    const latestRefreshToken = getRefreshToken();
    if (!latestRefreshToken) {
      return null;
    }
    if (latestRefreshToken !== refreshToken) {
      refreshToken = latestRefreshToken;
    }
  }
}

type RefreshResult =
  | { status: 'authenticated'; accessToken: string }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

async function refreshAccessToken(): Promise<RefreshResult> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return { status: 'unauthenticated' };
  }

  if (!refreshPromise || refreshPromiseToken !== refreshToken) {
    refreshPromiseToken = refreshToken;
    refreshPromise = withRefreshLock(restoreWithRetry);
  }

  const pendingRefresh = refreshPromise;
  try {
    const tokens = await pendingRefresh;
    if (
      tokens &&
      getAccessToken() === tokens.accessToken &&
      getRefreshToken() === tokens.refreshToken
    ) {
      return { status: 'authenticated', accessToken: tokens.accessToken };
    }
    return getRefreshToken()
      ? { status: 'unavailable' }
      : { status: 'unauthenticated' };
  } finally {
    if (refreshPromise === pendingRefresh) {
      refreshPromise = undefined;
      refreshPromiseToken = undefined;
    }
  }
}

async function performRestoreSession(): Promise<SessionStatus> {
  if (!getRefreshToken()) {
    setSessionStatus('unauthenticated');
    return 'unauthenticated';
  }

  try {
    const result = await refreshAccessToken();
    if (result.status === 'authenticated') {
      setSessionStatus('authenticated');
      return 'authenticated';
    }
    setSessionStatus(result.status);
    return result.status;
  } catch {
    console.error('Unable to restore the saved session.');
    const status = getRefreshToken() ? 'unavailable' : 'unauthenticated';
    setSessionStatus(status);
    return status;
  }
}

export function restoreSession(): Promise<SessionStatus> {
  if (restorePromise) {
    return restorePromise;
  }
  const pendingRestore = performRestoreSession();
  restorePromise = pendingRestore;
  void pendingRestore.then(
    () => {
      if (restorePromise === pendingRestore) {
        restorePromise = undefined;
      }
    },
    () => {
      if (restorePromise === pendingRestore) {
        restorePromise = undefined;
      }
    },
  );
  return pendingRestore;
}

async function retryWithAccessToken(
  request: Request,
  accessToken: string,
): Promise<Response> {
  const refreshToken = getRefreshToken();
  const response = await trackApiRequest(() =>
    globalThis.fetch(withAccessToken(request, accessToken)),
  );
  if (
    response.status === 401 &&
    getRefreshToken() === refreshToken
  ) {
    clearSession();
  }
  return response;
}

async function authenticatedFetch(request: Request): Promise<Response> {
  const accessTokenAtRequest = getAccessToken();
  const retryRequest = request.clone();
  const response = await trackApiRequest(() =>
    globalThis.fetch(withAccessToken(request, accessTokenAtRequest)),
  );

  if (response.status !== 401 || isAuthEndpoint(request)) {
    return response;
  }

  const currentAccessToken = getAccessToken();
  if (currentAccessToken && currentAccessToken !== accessTokenAtRequest) {
    return retryWithAccessToken(retryRequest, currentAccessToken);
  }

  const refreshed = await refreshAccessToken();
  if (refreshed.status !== 'authenticated') {
    setSessionStatus(refreshed.status);
    return response;
  }

  return retryWithAccessToken(retryRequest, refreshed.accessToken);
}

export const api = createClient<paths>({
  baseUrl: API_URL,
  fetch: authenticatedFetch,
});

export async function revokeSession(refreshToken: string): Promise<Response> {
  const pendingRefresh = refreshPromise;
  const pendingRefreshToken = refreshPromiseToken;
  let tokenToRevoke = refreshToken;

  if (pendingRefresh && pendingRefreshToken === refreshToken) {
    const refreshedTokens = await pendingRefresh;
    if (refreshedTokens) {
      tokenToRevoke = refreshedTokens.refreshToken;
    }
  }

  const { response } = await api.POST('/auth/logout', {
    body: { refreshToken: tokenToRevoke },
  });
  return response;
}