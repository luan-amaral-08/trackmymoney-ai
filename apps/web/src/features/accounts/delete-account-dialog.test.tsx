import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { formatMoney } from '@/lib/format';
import { DeleteAccountDialog } from './delete-account-dialog';

const mocks = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock('./hooks', () => ({
  useDeleteAccount: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

const account = {
  id: 'account-id', userId: 'user-id', name: 'Main', currency: 'EUR', openingBalanceCents: 5000,
  isDefault: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

describe('DeleteAccountDialog', () => {
  beforeEach(() => {
    mocks.remove.mockReset().mockResolvedValue(undefined);
  });

  it('shows the account and current balance and keeps open on a 409', async () => {
    mocks.remove.mockRejectedValueOnce(new ApiError(409, 'Conflict'));
    render(<DeleteAccountDialog account={account} balanceCents={125000} open onOpenChange={vi.fn()} onDeleted={vi.fn()} onAlreadyDeleted={vi.fn()} />);
    expect(screen.getByRole('alertdialog').textContent).toContain(formatMoney(125000, 'EUR'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("This account has transactions, so it can't be deleted.");
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('closes and reports when the account was already deleted', async () => {
    mocks.remove.mockRejectedValueOnce(new ApiError(404, 'Missing'));
    const onAlreadyDeleted = vi.fn();
    const onOpenChange = vi.fn();
    render(<DeleteAccountDialog account={account} balanceCents={5000} open onOpenChange={onOpenChange} onDeleted={vi.fn()} onAlreadyDeleted={onAlreadyDeleted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onAlreadyDeleted).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
