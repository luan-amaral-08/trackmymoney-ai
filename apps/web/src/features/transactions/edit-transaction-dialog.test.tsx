import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { EditTransactionDialog } from './edit-transaction-dialog';
import type { Transaction } from './transaction-form';

const mocks = vi.hoisted(() => ({
  accounts: vi.fn(),
  categories: vi.fn(),
  mutation: vi.fn(),
}));

vi.mock('./hooks', () => ({
  useAccounts: mocks.accounts,
  useCategories: mocks.categories,
  useUpdateTransaction: mocks.mutation,
}));

const account = {
  id: '123e4567-e89b-42d3-a456-426614174000',
  userId: 'user',
  name: 'Cash',
  currency: 'EUR',
  openingBalanceCents: 0,
  isDefault: true,
  createdAt: '',
  updatedAt: '',
};
const archivedFood = {
  id: '123e4567-e89b-42d3-a456-426614174001',
  userId: 'user',
  name: 'Food',
  type: 'EXPENSE' as const,
  archivedAt: '2026-01-01T00:00:00.000Z',
  color: null,
  icon: null,
  createdAt: '',
};
const salary = {
  ...archivedFood,
  id: '123e4567-e89b-42d3-a456-426614174002',
  name: 'Salary',
  type: 'INCOME' as const,
  archivedAt: null,
};
const transaction: Transaction = {
  id: '123e4567-e89b-42d3-a456-426614174003',
  userId: 'user',
  type: 'EXPENSE',
  source: 'MANUAL',
  accountId: account.id,
  categoryId: archivedFood.id,
  amountCents: 1250,
  description: 'Lunch',
  merchant: 'Cafe',
  date: '2026-02-28T00:00:00.000Z',
  createdAt: '',
  updatedAt: '',
  category: { id: archivedFood.id, name: archivedFood.name, color: null, icon: null },
  account: { id: account.id, name: account.name },
};
const mutateAsync = vi.fn();
const onSaved = vi.fn();

function renderDialog(transactionToEdit = transaction) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={client}>
      <EditTransactionDialog
        transaction={transactionToEdit}
        open
        onOpenChange={vi.fn()}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { ...result, client };
}

async function selectCategory(name: string) {
  fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
  fireEvent.click(await screen.findByRole('option', { name }));
}

describe('EditTransactionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts.mockReturnValue({ data: [account], isPending: false, isError: false, refetch: vi.fn() });
    mocks.categories.mockReturnValue({ data: [archivedFood, salary], isPending: false, isError: false, refetch: vi.fn() });
    mocks.mutation.mockReturnValue({ mutateAsync, isPending: false });
    mutateAsync.mockResolvedValue({});
  });

  it('prefills the form, disables Save until changed, and sends only the changed field', async () => {
    renderDialog();
    expect(screen.getByLabelText('Amount')).toHaveValue('12.50');
    expect(screen.getByLabelText('Description')).toHaveValue('Lunch');
    expect(screen.getByLabelText('Merchant (optional)')).toHaveValue('Cafe');
    expect(screen.getByLabelText('Date')).toHaveValue('2026-02-28');
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Food (archived)');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Dinner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      id: transaction.id,
      body: { description: 'Dinner' },
    }));
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('resets the form when opened for a different transaction', async () => {
    const { rerender, client } = renderDialog();
    const nextTransaction = { ...transaction, id: '123e4567-e89b-42d3-a456-426614174006', description: 'Coffee' };
    rerender(
      <QueryClientProvider client={client}>
        <EditTransactionDialog
          transaction={nextTransaction}
          open
          onOpenChange={vi.fn()}
          onSaved={onSaved}
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByLabelText('Description')).toHaveValue('Coffee');
    });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('sends null when the merchant is cleared and leaves an archived category unchanged', async () => {
    renderDialog();
    fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    const option = await screen.findByRole('option', { name: 'Food (archived)' });
    expect(option).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.change(screen.getByLabelText('Merchant (optional)'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      id: transaction.id,
      body: { merchant: null },
    }));
  });

  it('clears category on type change and requires selecting a category for the new type', async () => {
    renderDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Select a category');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Select a category.')).toBeInTheDocument();
    await selectCategory('Salary');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      id: transaction.id,
      body: { categoryId: salary.id },
    }));
  });

  it.each([
    [new ApiError(400, 'Invalid transaction'), 'Invalid transaction'],
    [new ApiError(404, 'missing'), 'This transaction no longer exists. The list was refreshed.'],
    [new ApiError(429, 'limited'), 'Too many requests. Please wait a moment.'],
    [new TypeError('network'), 'Could not save the transaction. Please try again.'],
  ])('shows a safe message and keeps values after failure', async (error, message) => {
    mutateAsync.mockRejectedValue(error);
    renderDialog();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Keep this value' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Description')).toHaveValue('Keep this value');
  });

  it('ignores a second submit while the first request is pending', async () => {
    let resolve!: (value: object) => void;
    mutateAsync.mockReturnValue(new Promise((done) => { resolve = done; }));
    renderDialog();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Updated' } });
    const save = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledOnce());
    resolve({});
  });

  it('shows the account select only when multiple accounts are available', () => {
    const { unmount } = renderDialog();
    expect(screen.queryByRole('combobox', { name: 'Account' })).not.toBeInTheDocument();
    unmount();
    mocks.accounts.mockReturnValue({
      data: [account, { ...account, id: '123e4567-e89b-42d3-a456-426614174004', name: 'Other' }],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderDialog();
    expect(screen.getByRole('combobox', { name: 'Account' })).toBeInTheDocument();
  });
});
