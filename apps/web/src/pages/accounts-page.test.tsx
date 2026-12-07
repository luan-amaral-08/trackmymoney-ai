import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsPage } from './accounts-page';
import { formatMoney } from '@/lib/format';

const mocks = vi.hoisted(() => ({
  accounts: vi.fn(),
  summary: vi.fn(),
  setDefault: vi.fn(),
}));

vi.mock('@/features/transactions/hooks', () => ({ useAccounts: () => mocks.accounts() }));
vi.mock('@/features/dashboard/hooks', () => ({ useSummary: () => mocks.summary() }));
vi.mock('@/features/accounts/hooks', () => ({
  useSetDefaultAccount: () => ({ mutateAsync: mocks.setDefault, isPending: false }),
}));
vi.mock('@/features/accounts/account-dialog', () => ({
  AccountDialog: ({ open, account, onSaved }: { open: boolean; account?: { name: string }; onSaved: (created: boolean) => void }) =>
    open ? <div role="dialog"><p>{account?.name ?? 'New account'}</p><button onClick={() => onSaved(!account)}>Save mock account</button></div> : null,
}));
vi.mock('@/features/accounts/delete-account-dialog', () => ({
  DeleteAccountDialog: ({ account, open, onDeleted, onAlreadyDeleted }: {
    account: { name: string }; open: boolean; onDeleted: () => void; onAlreadyDeleted: () => void;
  }) => open ? <div role="dialog"><p>{account.name}</p><button onClick={onDeleted}>Delete mock account</button>
    <button onClick={onAlreadyDeleted}>Already deleted</button></div> : null,
}));

const accounts = [
  { id: 'main', userId: 'u', name: 'Main', currency: 'EUR', openingBalanceCents: 0, isDefault: true, createdAt: '', updatedAt: '' },
  { id: 'travel', userId: 'u', name: 'Travel', currency: 'USD', openingBalanceCents: 10000, isDefault: false, createdAt: '', updatedAt: '' },
];

describe('AccountsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts.mockReturnValue({ data: accounts, isPending: false, isError: false, refetch: vi.fn() });
    mocks.summary.mockReturnValue({
      data: { balances: [
        { accountId: 'main', balanceCents: 123450, currency: 'EUR', name: 'Main' },
        { accountId: 'travel', balanceCents: -5000, currency: 'USD', name: 'Travel' },
      ] },
      isPending: false, isError: false,
    });
    mocks.setDefault.mockResolvedValue({});
  });
  afterEach(() => vi.useRealTimers());

  it('renders accounts, balances, and default-account menu restrictions', async () => {
    render(<AccountsPage />);
    expect(screen.getByText('Main')).toBeInTheDocument();
    expect(screen.getByLabelText('Current balance for Main').textContent).toBe(formatMoney(123450, 'EUR'));
    expect(screen.getByLabelText('Current balance for Travel').textContent).toBe(formatMoney(-5000, 'USD'));
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Main' }));
    expect(screen.queryByRole('menuitem', { name: 'Set as default' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete (set another account as default first)' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Travel' }));
    expect(screen.getByRole('menuitem', { name: 'Set as default' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows a dash while balances load and still renders accounts after summary failure', () => {
    mocks.summary.mockReturnValue({ data: undefined, isPending: true, isError: false });
    const { rerender } = render(<AccountsPage />);
    expect(screen.getByLabelText('Current balance for Main')).toHaveTextContent('—');
    mocks.summary.mockReturnValue({ data: undefined, isPending: false, isError: true });
    rerender(<AccountsPage />);
    expect(screen.getByText('Main')).toBeInTheDocument();
    expect(screen.getByLabelText('Current balance for Main')).toHaveTextContent('—');
  });

  it('renders pending, error/retry, and empty account states', () => {
    const refetch = vi.fn();
    mocks.accounts.mockReturnValue({ data: undefined, isPending: true, isError: false, refetch });
    const { rerender } = render(<AccountsPage />);
    expect(screen.getByRole('status', { name: 'Loading accounts' })).toBeInTheDocument();

    mocks.accounts.mockReturnValue({ data: undefined, isPending: false, isError: true, refetch });
    rerender(<AccountsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);

    mocks.accounts.mockReturnValue({ data: [], isPending: false, isError: false, refetch });
    rerender(<AccountsPage />);
    expect(screen.getByText('No accounts yet.')).toBeInTheDocument();
  });

  it('changes the default, announces success, and dismisses status after four seconds', async () => {
    vi.useFakeTimers();
    render(<AccountsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Travel' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Set as default' }));
      await Promise.resolve();
    });
    expect(mocks.setDefault).toHaveBeenCalledWith('travel');
    expect(screen.getByRole('status')).toHaveTextContent('Default account changed.');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('announces account creation and deletion', () => {
    render(<AccountsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save mock account' }));
    expect(screen.getByRole('status')).toHaveTextContent('Account created.');
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Travel' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete mock account' }));
    expect(screen.getByRole('status')).toHaveTextContent('Account deleted.');
  });
});
