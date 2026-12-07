import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';
import {
  useArchiveCategory,
  useCreateCategory,
  useDeleteCategory,
  useUnarchiveCategory,
  useUpdateCategory,
} from './hooks';

type Harness<T> = { mutateAsync(input: T): Promise<unknown> };

async function verifyMutation<T>(
  hook: () => Harness<T>,
  input: T,
  spy: unknown,
  expectedArgs: unknown[],
  success: boolean,
) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(hook, { wrapper });
  await act(async () => {
    try {
      await result.current.mutateAsync(input);
    } catch {
      // The failure path is asserted below.
    }
  });
  expect(spy).toHaveBeenCalledWith(...expectedArgs);
  if (success) {
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(4));
    for (const key of [queryKeys.categories.all, queryKeys.accounts.all, queryKeys.transactions.all, queryKeys.dashboard.all]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: key });
    }
  } else {
    expect(invalidate).not.toHaveBeenCalled();
  }
  client.clear();
}

afterEach(() => vi.restoreAllMocks());

describe('category mutations', () => {
  it.each([true, false])('creates and invalidates on success only: %s', async (success) => {
    const body = { name: 'Food', type: 'EXPENSE' as const };
    const spy = vi.spyOn(api, 'POST').mockResolvedValue(success
      ? { data: {} as never, response: new Response(null, { status: 201 }) }
      : { error: { message: 'Conflict' }, response: new Response(null, { status: 409 }) } as never);
    await verifyMutation(useCreateCategory, body, spy, ['/categories', { body }], success);
  });

  it.each([true, false])('updates and invalidates on success only: %s', async (success) => {
    const body = { name: 'Dining' };
    const spy = vi.spyOn(api, 'PATCH').mockResolvedValue(success
      ? { data: {} as never, response: new Response(null, { status: 200 }) }
      : { error: { message: 'Missing' }, response: new Response(null, { status: 404 }) } as never);
    await verifyMutation(useUpdateCategory, { id: 'category-id', body }, spy, [
      '/categories/{id}', { params: { path: { id: 'category-id' } }, body },
    ], success);
  });

  it.each([
    ['archives', useArchiveCategory, '/categories/{id}/archive'],
    ['restores', useUnarchiveCategory, '/categories/{id}/unarchive'],
  ] as const)('%s and invalidates on success only', async (_label, hook, endpoint) => {
    for (const success of [true, false]) {
      const spy = vi.spyOn(api, 'POST').mockResolvedValue(success
        ? { data: {} as never, response: new Response(null, { status: 200 }) }
        : { error: { message: 'Missing' }, response: new Response(null, { status: 404 }) } as never);
      await verifyMutation(hook, 'category-id', spy, [endpoint, { params: { path: { id: 'category-id' } } }], success);
      spy.mockRestore();
    }
  });

  it.each([true, false])('deletes and invalidates on success only: %s', async (success) => {
    const spy = vi.spyOn(api, 'DELETE').mockResolvedValue((success
      ? { response: new Response(null, { status: 204 }) }
      : { error: { message: 'Conflict' }, response: new Response(null, { status: 409 }) }) as never);
    await verifyMutation(useDeleteCategory, 'category-id', spy, [
      '/categories/{id}', { params: { path: { id: 'category-id' } } },
    ], success);
  });
});
