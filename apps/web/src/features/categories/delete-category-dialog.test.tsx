import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { DeleteCategoryDialog } from './delete-category-dialog';

const mocks = vi.hoisted(() => ({ remove: vi.fn(), archive: vi.fn() }));
vi.mock('./hooks', () => ({
  useDeleteCategory: () => ({ mutateAsync: mocks.remove, isPending: false }),
  useArchiveCategory: () => ({ mutateAsync: mocks.archive, isPending: false }),
}));

const category = {
  id: 'category-id', userId: 'user-id', name: 'Food', type: 'EXPENSE' as const, color: null,
  icon: null, archivedAt: null, createdAt: '2026-01-01T00:00:00Z',
};

describe('DeleteCategoryDialog', () => {
  beforeEach(() => {
    mocks.remove.mockReset().mockResolvedValue(undefined);
    mocks.archive.mockReset().mockResolvedValue({});
  });

  it('offers archive instead after a transaction conflict and closes after archiving', async () => {
    mocks.remove.mockRejectedValueOnce(new ApiError(409, 'Conflict'));
    const onArchived = vi.fn();
    const onOpenChange = vi.fn();
    render(<DeleteCategoryDialog category={category} open onOpenChange={onOpenChange} onDeleted={vi.fn()} onAlreadyDeleted={vi.fn()} onArchived={onArchived} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("This category has transactions, so it can't be deleted. Archive it instead?");
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Archive instead' }));
    await waitFor(() => expect(mocks.archive).toHaveBeenCalledWith('category-id'));
    expect(onArchived).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes and reports when the category was already deleted', async () => {
    mocks.remove.mockRejectedValueOnce(new ApiError(404, 'Missing'));
    const onAlreadyDeleted = vi.fn();
    const onOpenChange = vi.fn();
    render(<DeleteCategoryDialog category={category} open onOpenChange={onOpenChange} onDeleted={vi.fn()} onAlreadyDeleted={onAlreadyDeleted} onArchived={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onAlreadyDeleted).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
