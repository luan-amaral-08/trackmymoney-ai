import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { CategoryDialog } from './category-dialog';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  query: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('./hooks', () => ({
  useCreateCategory: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateCategory: () => ({ mutateAsync: mocks.update, isPending: false }),
}));
vi.mock('@/features/transactions/hooks', () => ({
  useCategories: () => mocks.query(),
}));

const category = {
  id: 'category-id', userId: 'user-id', name: 'Food', type: 'EXPENSE' as const, color: '#EF4444',
  icon: null, archivedAt: null, createdAt: '2026-01-01T00:00:00Z',
};

function renderCreate(onSaved = vi.fn()) {
  render(<CategoryDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
  return onSaved;
}

describe('CategoryDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockReturnValue({ data: [], refetch: mocks.refetch });
    mocks.create.mockResolvedValue({});
    mocks.update.mockResolvedValue({});
  });

  it('validates required names and sends the selected create values', async () => {
    renderCreate();
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));
    expect(await screen.findByText('Enter a category name.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Bills  ' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Bills', type: 'INCOME',
    })));
  });

  it('prefills edit values, keeps type read-only, and disables Save until changed', () => {
    render(<CategoryDialog category={category} open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByLabelText('Name')).toHaveValue('Food');
    expect(screen.getByText("The type can't be changed")).toBeInTheDocument();
    expect(screen.getByText('Expense')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Dining' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('prevents a double submit and sends only the changed edit fields', async () => {
    let finish!: (value: object) => void;
    mocks.update.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<CategoryDialog category={category} open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Dining' } });
    const form = screen.getByLabelText('Name').closest('form');
    if (!form) throw new Error('Category form was not rendered.');
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith({ id: 'category-id', body: { name: 'Dining' } });
    finish({});
  });

  it.each([
    [400, 'Bad input', 'Bad input'],
    [409, 'Duplicate name', 'Duplicate name'],
    [404, '', 'This category no longer exists. The list was refreshed.'],
    [429, '', 'Too many requests. Please wait a moment.'],
    [0, '', 'Could not save the category. Please try again.'],
  ])('shows status-specific errors and preserves values (%s)', async (status, backend, message) => {
    mocks.create.mockRejectedValueOnce(status ? new ApiError(status, backend) : new Error('network'));
    renderCreate();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Keep my value' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Name')).toHaveValue('Keep my value');
    if (status === 404) expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});
