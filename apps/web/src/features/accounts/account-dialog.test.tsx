import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { formatMoney } from '@/lib/format';
import { AccountDialog } from './account-dialog';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('./hooks', () => ({
  useCreateAccount: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateAccount: () => ({ mutateAsync: mocks.update, isPending: false }),
}));
vi.mock('@/features/transactions/hooks', () => ({
  useAccounts: () => ({ refetch: mocks.refetch }),
}));

const account = {
  id: 'account-id', userId: 'user-id', name: 'Main', currency: 'EUR', openingBalanceCents: -1250,
  isDefault: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

function renderCreate(onSaved = vi.fn()) {
  render(<AccountDialog open accounts={[]} onOpenChange={vi.fn()} onSaved={onSaved} />);
  return onSaved;
}

describe('AccountDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.create.mockResolvedValue({});
    mocks.update.mockResolvedValue({});
  });

  it('validates names and previews a signed opening balance', async () => {
    renderCreate();
    expect(screen.getByText('EUR')).toBeInTheDocument();
    expect(screen.getByText("The currency can't be changed after the account is created.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByText('Enter an account name.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pocket' } });
    fireEvent.change(screen.getByLabelText('Opening balance'), { target: { value: '-12,50' } });
    expect(screen.getByText(/^=/).textContent).toBe(`= ${formatMoney(-1250, 'EUR')}`);
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith({
      name: 'Pocket', currency: 'EUR', openingBalanceCents: -1250,
    }));
  });

  it('prefills edit fields, displays currency read-only and disables Save until changed', () => {
    render(<AccountDialog account={account} accounts={[account]} open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByLabelText('Name')).toHaveValue('Main');
    expect(screen.getByLabelText('Opening balance')).toHaveValue('-12.50');
    expect(screen.getByText("Changing the opening balance changes this account's balance.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Savings' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('prevents a double submit and sends only changed account fields', async () => {
    let finish!: (value: object) => void;
    mocks.update.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<AccountDialog account={account} accounts={[account]} open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Savings' } });
    const form = screen.getByLabelText('Name').closest('form');
    if (!form) throw new Error('Account form was not rendered.');
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith({ id: 'account-id', body: { name: 'Savings' } });
    finish({});
  });

  it.each([
    [400, 'Bad input', 'Bad input'],
    [409, 'Duplicate name', 'Duplicate name'],
    [404, '', 'This account no longer exists. The list was refreshed.'],
    [429, '', 'Too many requests. Please wait a moment.'],
    [0, '', 'Could not save the account. Please try again.'],
  ])('shows status-specific errors and preserves values (%s)', async (status, backend, message) => {
    mocks.create.mockRejectedValueOnce(status ? new ApiError(status, backend) : new Error('network'));
    renderCreate();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Keep my value' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Name')).toHaveValue('Keep my value');
    if (status === 404) expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});
