import { describe, expect, it } from 'vitest';
import { ApiError, unwrap, unwrapVoid } from '@/lib/api/unwrap';

describe('unwrap', () => {
  it('reads string code and resetsAt fields from error bodies', async () => {
    const request = Promise.resolve({
      error: { message: 'Limit', code: 'AI_USER_LIMIT', resetsAt: '2026-01-02T10:30:00Z' },
      response: new Response(null, { status: 429 }),
    });
    try {
      await unwrap(request);
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 429,
        message: 'Limit',
        code: 'AI_USER_LIMIT',
        resetsAt: '2026-01-02T10:30:00Z',
      });
    }
  });

  it('ignores missing and non-string code and resetsAt fields', async () => {
    const request = Promise.resolve({
      error: { message: 'Limit', code: 123, resetsAt: false },
      response: new Response(null, { status: 429 }),
    });
    try {
      await unwrap(request);
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 429, message: 'Limit' });
      expect((error as ApiError).code).toBeUndefined();
      expect((error as ApiError).resetsAt).toBeUndefined();
    }
  });
  it('returns successful response data', async () => {
    const data = { incomeCents: 120000 };
    const request = Promise.resolve({
      data,
      response: new Response(null, { status: 200 }),
    });

    await expect(unwrap(request)).resolves.toBe(data);
  });

  it('throws an ApiError with the HTTP status and normalized message', async () => {
    const request = Promise.resolve({
      error: { message: ['Date range is invalid', 'Try again'] },
      response: new Response(null, { status: 400, statusText: 'Bad Request' }),
    });

    await expect(unwrap(request)).rejects.toEqual(
      new ApiError(400, 'Date range is invalid, Try again'),
    );
  });

  it('throws when a response has neither data nor an error body', async () => {
    const request = Promise.resolve({
      response: new Response(null, { status: 401, statusText: 'Unauthorized' }),
    });

    await expect(unwrap(request)).rejects.toEqual(
      new ApiError(401, 'Unauthorized'),
    );
  });
});

describe('unwrapVoid', () => {
  it('resolves successful responses without a body', async () => {
    await expect(unwrapVoid(Promise.resolve({
      response: new Response(null, { status: 204 }),
    }))).resolves.toBeUndefined();
  });

  it.each([404, 500])('throws an ApiError for status %s', async (status) => {
    await expect(unwrapVoid(Promise.resolve({
      error: { message: 'Request failed' },
      response: new Response(null, { status, statusText: 'Request failed' }),
    }))).rejects.toEqual(new ApiError(status, 'Request failed'));
  });

  it('propagates network errors', async () => {
    const networkError = new TypeError('Network unavailable');
    await expect(unwrapVoid(Promise.reject(networkError))).rejects.toBe(networkError);
  });
});
