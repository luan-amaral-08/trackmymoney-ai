import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { formatMoney } from '@/lib/format';
import { todayLocalDay } from '@/lib/period';
import { CreateTransactionDialog } from './create-transaction-dialog';

const mocks = vi.hoisted(() => ({ accounts: vi.fn(), categories: vi.fn(), mutation: vi.fn() }));
vi.mock('./hooks', () => ({
  useAccounts: mocks.accounts, useCategories: mocks.categories, useCreateTransaction: mocks.mutation,
}));
vi.mock('@/features/ai/hooks', () => ({
  useConfirmAiTransaction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const account = { id: '123e4567-e89b-42d3-a456-426614174000', name: 'Cash', currency: 'EUR', isDefault: true };
const food = { id: '123e4567-e89b-42d3-a456-426614174001', name: 'Food', type: 'EXPENSE', archivedAt: null };
const salary = { id: '123e4567-e89b-42d3-a456-426614174002', name: 'Salary', type: 'INCOME', archivedAt: null };
const mutate = vi.fn();
const accountRefetch = vi.fn();
const categoryRefetch = vi.fn();
const created = vi.fn();

function Harness() {
  const [open, setOpen] = useState(true);
  return <><button onClick={() => setOpen(true)}>Open form</button><CreateTransactionDialog open={open} onOpenChange={setOpen} onCreated={created} /></>;
}

async function selectCategory(name = 'Food') {
  fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
  fireEvent.click(await screen.findByRole('option', { name }));
}

async function fill() {
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '12,5' } });
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: ' Lunch ' } });
  await selectCategory();
}

describe('CreateTransactionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts.mockReturnValue({ data: [account], isPending: false, isError: false, refetch: accountRefetch });
    mocks.categories.mockReturnValue({ data: [food, salary], isPending: false, isError: false, refetch: categoryRefetch });
    mocks.mutation.mockReturnValue({ mutateAsync: mutate, isPending: false });
    mutate.mockResolvedValue({});
  });

  it('validates required fields and previews only valid amounts', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));
    expect(await screen.findByText('Enter an amount.')).toBeInTheDocument();
    expect(screen.getByText('Enter a description of 1 to 200 characters.')).toBeInTheDocument();
    expect(screen.getByText('Select a category.')).toBeInTheDocument();
    const input = screen.getByLabelText('Amount');
    fireEvent.change(input, { target: { value: '12.50' } });
    const preview = `= ${formatMoney(1250, 'EUR').replace(/\s/g, ' ')}`;
    expect(screen.getByText(preview)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '12.' } });
    expect(screen.queryByText(preview)).not.toBeInTheDocument();
  });

  it('filters categories by type and clears the previous selection', async () => {
    render(<Harness />);
    await selectCategory();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Food');
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Select a category');
    fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    expect(await screen.findByRole('option', { name: 'Salary' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Food' })).not.toBeInTheDocument();
  });

  it('submits once, closes on success, and reopens clean', async () => {
    let resolve!: (value: object) => void;
    mutate.mockReturnValue(new Promise((done) => { resolve = done; }));
    render(<Harness />);
    await fill();
    const button = screen.getByRole('button', { name: 'Save transaction' });
    fireEvent.click(button);
    await waitFor(() => expect(mutate).toHaveBeenCalledOnce());
    expect(mutate).toHaveBeenCalledWith({ accountId: account.id, categoryId: food.id, amountCents: 1250, description: 'Lunch', date: todayLocalDay() });
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Saving…' }));
    expect(mutate).toHaveBeenCalledOnce();
    resolve({});
    await waitFor(() => expect(created).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Open form' }));
    expect(await screen.findByLabelText('Amount')).toHaveValue('');
    expect(screen.getByLabelText('Date')).toHaveValue(todayLocalDay());
  });

  it.each([
    [new ApiError(400, 'Invalid description'), 'Invalid description'],
    [new ApiError(404, 'missing'), 'The account or category no longer exists. The lists were refreshed.'],
    [new ApiError(429, 'limited'), 'Too many requests. Please wait a moment.'],
    [new TypeError('network'), 'Could not save the transaction. Please try again.'],
  ])('shows a safe error and preserves the values', async (error, message) => {
    mutate.mockRejectedValue(error);
    render(<Harness />);
    await fill();
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Amount')).toHaveValue('12,5');
    expect(screen.getByLabelText('Description')).toHaveValue(' Lunch ');
    if (error instanceof ApiError && error.status === 404) {
      expect(accountRefetch).toHaveBeenCalledOnce();
      expect(categoryRefetch).toHaveBeenCalledOnce();
    }
  });

  it('shows account selection only for multiple accounts', () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByRole('combobox', { name: 'Account' })).not.toBeInTheDocument();
    unmount();
    mocks.accounts.mockReturnValue({ data: [account, { ...account, id: 'other', name: 'Other' }], isPending: false, isError: false, refetch: accountRefetch });
    render(<Harness />);
    expect(screen.getByRole('combobox', { name: 'Account' })).toBeInTheDocument();
  });

  it('resets on cancel and initializes an account that loads later without losing edits', async () => {
    mocks.accounts.mockReturnValue({ isPending: true, isError: false, refetch: accountRefetch });
    const { rerender } = render(<Harness />);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Draft' } });
    mocks.accounts.mockReturnValue({ data: [account], isPending: false, isError: false, refetch: accountRefetch });
    rerender(<Harness />);
    expect(screen.getByLabelText('Description')).toHaveValue('Draft');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open form' }));
    expect(await screen.findByLabelText('Description')).toHaveValue('');
    expect(screen.getByLabelText('Date')).toHaveValue(todayLocalDay());
    await fill();
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));
    await waitFor(() => expect(mutate).toHaveBeenCalledOnce());
    expect(mutate.mock.calls[0][0].accountId).toBe(account.id);
  });

  it('explains when there are no categories for the selected type', () => {
    mocks.categories.mockReturnValue({ data: [food], isPending: false, isError: false, refetch: categoryRefetch });
    render(<Harness />);
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }));
    expect(screen.getByText('No categories for this type')).toBeInTheDocument();
  });

  it('disables submission during loading and offers retry on failure', () => {
    mocks.categories.mockReturnValue({ isPending: true, isError: false, refetch: categoryRefetch });
    const { rerender } = render(<Harness />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('button', { name: 'Save transaction' })).toBeDisabled();
    mocks.categories.mockReturnValue({ isPending: false, isError: true, refetch: categoryRefetch });
    rerender(<Harness />);
    const alert = screen.getByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(categoryRefetch).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Save transaction' })).toBeDisabled();
  });
});
