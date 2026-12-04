import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { formatDay } from '@/lib/format';
import { DeleteTransactionDialog } from './delete-transaction-dialog';
import type { Transaction } from './transaction-form';

const mocks = vi.hoisted(() => ({ accounts: vi.fn(), mutation: vi.fn() }));
vi.mock('./hooks', () => ({
  useAccounts: mocks.accounts,
  useDeleteTransaction: mocks.mutation,
}));

const transaction: Transaction = {
  id: '123e4567-e89b-42d3-a456-426614174003',
  userId: 'user',
  type: 'EXPENSE',
  source: 'MANUAL',
  accountId: '123e4567-e89b-42d3-a456-426614174000',
  categoryId: '123e4567-e89b-42d3-a456-426614174001',
  amountCents: 1250,
  description: 'Lunch',
  merchant: 'Cafe',
  date: '2026-02-28T00:00:00.000Z',
  createdAt: '',
  updatedAt: '',
  category: { id: '123e4567-e89b-42d3-a456-426614174001', name: 'Food', color: null, icon: null },
  account: { id: '123e4567-e89b-42d3-a456-426614174000', name: 'Cash' },
};
const mutateAsync = vi.fn();
const onOpenChange = vi.fn();
const onDeleted = vi.fn();
const onAlreadyDeleted = vi.fn();

function renderDialog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DeleteTransactionDialog
        transaction={transaction}
        open
        onOpenChange={onOpenChange}
        onDeleted={onDeleted}
        onAlreadyDeleted={onAlreadyDeleted}
      />
    </QueryClientProvider>,
  );
}

describe('DeleteTransactionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts.mockReturnValue({
      data: [{ id: transaction.accountId, currency: 'USD' }],
    });
    mocks.mutation.mockReturnValue({ mutateAsync, isPending: false });
    mutateAsync.mockResolvedValue(undefined);
  });

  it('shows the transaction details and irreversible warning', () => {
    renderDialog();
    expect(screen.getByText('Lunch')).toBeInTheDocument();
    const signedAmount = screen.getByText(/-.*12[,.]50/);
    expect(signedAmount).toHaveTextContent(/\$/);
    expect(screen.getByText(formatDay(transaction.date))).toBeInTheDocument();
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
  });

  it('closes on Cancel without making a request', () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
  });

  it('deletes the transaction, notifies the page, and closes', async () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(transaction.id));
    expect(onDeleted).toHaveBeenCalledOnce();
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
  });

  it('notifies the page when the transaction was already deleted', async () => {
    mutateAsync.mockRejectedValue(new ApiError(404, 'missing'));
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onAlreadyDeleted).toHaveBeenCalledOnce());
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
  });

  it('shows other failures and keeps the dialog open', async () => {
    mutateAsync.mockRejectedValue(new TypeError('network'));
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the transaction. Please try again.');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('disables the destructive action while pending', () => {
    mocks.mutation.mockReturnValue({ mutateAsync, isPending: true });
    renderDialog();
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
  });
});
