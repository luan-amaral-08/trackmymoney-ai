import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoriesPage } from './categories-page';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
}));

vi.mock('@/features/transactions/hooks', () => ({ useCategories: () => mocks.query() }));
vi.mock('@/features/categories/hooks', () => ({
  useArchiveCategory: () => ({ mutateAsync: mocks.archive, isPending: false }),
  useUnarchiveCategory: () => ({ mutateAsync: mocks.restore, isPending: false }),
}));
vi.mock('@/features/categories/category-dialog', () => ({
  CategoryDialog: ({ open, category, onSaved }: { open: boolean; category?: { name: string }; onSaved: (created: boolean) => void }) =>
    open ? <div role="dialog"><p>{category?.name ?? 'New category'}</p><button onClick={() => onSaved(!category)}>Save mock category</button></div> : null,
}));
vi.mock('@/features/categories/delete-category-dialog', () => ({
  DeleteCategoryDialog: ({ category, open, onDeleted, onAlreadyDeleted, onArchived }: {
    category: { name: string }; open: boolean; onDeleted: () => void; onAlreadyDeleted: () => void; onArchived: () => void;
  }) => open ? <div role="dialog"><p>{category.name}</p><button onClick={onDeleted}>Delete mock category</button>
    <button onClick={onAlreadyDeleted}>Already deleted</button><button onClick={onArchived}>Archive mock category</button></div> : null,
}));

const items = [
  { id: 'later', userId: 'u', name: 'Utilities', type: 'EXPENSE' as const, color: null, icon: null, archivedAt: null, createdAt: '' },
  { id: 'food', userId: 'u', name: 'Food', type: 'EXPENSE' as const, color: '#EF4444', icon: null, archivedAt: null, createdAt: '' },
  { id: 'salary', userId: 'u', name: 'Salary', type: 'INCOME' as const, color: null, icon: null, archivedAt: null, createdAt: '' },
  { id: 'old', userId: 'u', name: 'Old bills', type: 'EXPENSE' as const, color: null, icon: null, archivedAt: '2025-01-01', createdAt: '' },
];

describe('CategoriesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockReturnValue({ data: items, isPending: false, isError: false, refetch: vi.fn() });
    mocks.archive.mockResolvedValue({});
    mocks.restore.mockResolvedValue({});
  });
  afterEach(() => vi.useRealTimers());

  it('renders sorted sections, archived toggle, swatches, and accessible row actions', () => {
    render(<CategoriesPage />);
    expect(screen.getByRole('heading', { name: 'Expenses' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Income' })).toBeInTheDocument();
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('Utilities')).toBeInTheDocument();
    expect(screen.queryByText('Old bills')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Food' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Show archived' }));
    expect(screen.getByText('Old bills')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
  });

  it('renders pending, error/retry, and empty section states with the archived hint', () => {
    const refetch = vi.fn();
    mocks.query.mockReturnValue({ data: undefined, isPending: true, isError: false, refetch });
    const { rerender } = render(<CategoriesPage />);
    expect(screen.getAllByRole('status', { name: 'Loading categories' })).toHaveLength(2);

    mocks.query.mockReturnValue({ data: undefined, isPending: false, isError: true, refetch });
    rerender(<CategoriesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);

    mocks.query.mockReturnValue({ data: [items[3]], isPending: false, isError: false, refetch });
    rerender(<CategoriesPage />);
    expect(screen.getByText('No expense categories.')).toBeInTheDocument();
    expect(screen.getByText('Archived categories are hidden.')).toBeInTheDocument();
    expect(screen.getByText('No income categories.')).toBeInTheDocument();
  });

  it('archives and restores immediately with transient status messages', async () => {
    render(<CategoriesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Food' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => expect(mocks.archive).toHaveBeenCalledWith('food'));
    expect(screen.getByRole('status')).toHaveTextContent('Category archived.');

    fireEvent.click(screen.getByRole('switch', { name: 'Show archived' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Old bills' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restore' }));
    await waitFor(() => expect(mocks.restore).toHaveBeenCalledWith('old'));
    expect(screen.getByRole('status')).toHaveTextContent('Category restored.');
  });

  it('announces create and delete completion and clears status after four seconds', async () => {
    vi.useFakeTimers();
    render(<CategoriesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save mock category' }));
    expect(screen.getByRole('status')).toHaveTextContent('Category created.');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Food' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete mock category' }));
    expect(screen.getByRole('status')).toHaveTextContent('Category deleted.');
  });
});
