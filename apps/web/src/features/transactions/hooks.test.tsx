import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';
import { useCreateTransaction, useDeleteTransaction, useUpdateTransaction } from './hooks';

const body = { accountId: 'a', categoryId: 'c', amountCents: 100, description: 'test', date: '2026-01-01' };

describe('useCreateTransaction', () => {
  it.each([true, false])('only invalidates on success: %s', async (success) => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(
      success
        ? { data: {} as never, response: new Response(null, { status: 201 }) }
        : { error: { message: 'Bad request' }, response: new Response(null, { status: 400 }) },
    );
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useCreateTransaction(), { wrapper });
    await act(async () => { try { await result.current.mutateAsync(body); } catch { /* expected failure */ } });
    expect(post).toHaveBeenCalledWith('/transactions', { body });
    if (success) {
      await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.transactions.all });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.all });
    } else {
      expect(invalidate).not.toHaveBeenCalled();
    }
    post.mockRestore();
    client.clear();
  });

  describe('transaction update and delete mutations', () => {
    const wrapperFor = (client: QueryClient) => ({ children }: { children: ReactNode }) =>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    it.each([true, false])('updates and invalidates only after success: %s', async (success) => {
      const body = { description: 'updated' };
      const patch = vi.spyOn(api, 'PATCH').mockResolvedValue((success
          ? { data: {} as never, response: new Response(null, { status: 200 }) }
          : { error: { message: 'Not found' }, response: new Response(null, { status: 404 }) }) as never);
      const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
      const invalidate = vi.spyOn(client, 'invalidateQueries');
      const { result } = renderHook(() => useUpdateTransaction(), { wrapper: wrapperFor(client) });
      await act(async () => {
        try {
          await result.current.mutateAsync({ id: 'transaction-id', body });
        } catch {
          // Expected for the failure case.
        }
      });
      expect(patch).toHaveBeenCalledWith('/transactions/{id}', {
        params: { path: { id: 'transaction-id' } },
        body,
      });
      if (success) {
        await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
        expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.transactions.all });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.all });
      } else {
        expect(invalidate).not.toHaveBeenCalled();
      }
      patch.mockRestore();
      client.clear();
    });

    it.each([true, false])('deletes and invalidates only after success: %s', async (success) => {
      const remove = vi.spyOn(api, 'DELETE').mockResolvedValue((success
          ? { response: new Response(null, { status: 204 }) }
          : { error: { message: 'Not found' }, response: new Response(null, { status: 404 }) }) as never);
      const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
      const invalidate = vi.spyOn(client, 'invalidateQueries');
      const { result } = renderHook(() => useDeleteTransaction(), { wrapper: wrapperFor(client) });
      await act(async () => {
        try {
          await result.current.mutateAsync('transaction-id');
        } catch {
          // Expected for the failure case.
        }
      });
      expect(remove).toHaveBeenCalledWith('/transactions/{id}', {
        params: { path: { id: 'transaction-id' } },
      });
      if (success) {
        await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
        expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.transactions.all });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.all });
      } else {
        expect(invalidate).not.toHaveBeenCalled();
      }
      remove.mockRestore();
      client.clear();
    });
  });
});
