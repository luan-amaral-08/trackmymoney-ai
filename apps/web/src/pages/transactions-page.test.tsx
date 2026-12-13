import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransactionsPage } from './transactions-page';

const pageMocks = vi.hoisted(() => ({
  transaction: {
    id: 'transaction-1',
    description: 'Groceries',
  },
}));

vi.mock('@/features/transactions/transaction-filters-bar', () => ({ TransactionFiltersBar: () => null }));
vi.mock('@/features/transactions/transactions-pagination', () => ({ TransactionsPagination: () => null }));
vi.mock('@/features/transactions/transactions-table', () => ({
  TransactionsTable: ({ onAddTransaction, onEdit, onDelete }: {
    onAddTransaction: () => void;
    onEdit: (transaction: typeof pageMocks.transaction) => void;
    onDelete: (transaction: typeof pageMocks.transaction) => void;
  }) => <>
    <button onClick={onAddTransaction}>Empty add</button>
    <button onClick={() => onEdit(pageMocks.transaction)}>Edit row</button>
    <button onClick={() => onDelete(pageMocks.transaction)}>Delete row</button>
  </>,
}));
vi.mock('@/features/ai/quick-add', () => ({
  QuickAdd: () => null,
}));
vi.mock('@/features/transactions/create-transaction-dialog', () => ({
  CreateTransactionDialog: ({ open, onCreated }: { open: boolean; onCreated: () => void }) =>
    open ? <div role="dialog"><button onClick={onCreated}>Complete</button></div> : null,
}));
vi.mock('@/features/transactions/edit-transaction-dialog', () => ({
  EditTransactionDialog: ({ transaction, open, onSaved }: {
    transaction: typeof pageMocks.transaction;
    open: boolean;
    onSaved: () => void;
  }) => open ? <div role="dialog"><p>{transaction.description}</p><button onClick={onSaved}>Complete edit</button></div> : null,
}));
vi.mock('@/features/transactions/delete-transaction-dialog', () => ({
  DeleteTransactionDialog: ({ transaction, open, onDeleted, onAlreadyDeleted }: {
    transaction: typeof pageMocks.transaction;
    open: boolean;
    onDeleted: () => void;
    onAlreadyDeleted: () => void;
  }) => open ? <div role="dialog"><p>{transaction.description}</p><button onClick={onDeleted}>Complete delete</button><button onClick={onAlreadyDeleted}>Already deleted</button></div> : null,
}));

function Location() {
  const location = useLocation();
  return <div aria-label="URL">{location.search}</div>;
}

function renderPage(path = '/transactions') {
  render(<MemoryRouter initialEntries={[path]}><TransactionsPage /><Location /></MemoryRouter>);
}

describe('TransactionsPage', () => {
  afterEach(() => vi.useRealTimers());
  it('opens the dialog from the header and empty state', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('opens the dialog from the empty state', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Empty add' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('opens from the URL and removes only new', () => {
    renderPage('/transactions?new=1&type=INCOME');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveTextContent('?type=INCOME');
  });
  it('announces success for four seconds', () => {
    vi.useFakeTimers();
    renderPage('/transactions?new=1');
    fireEvent.click(screen.getByRole('button', { name: 'Complete' }));
    expect(screen.getByRole('status')).toHaveTextContent('Transaction added.');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('opens the edit dialog with the selected transaction and announces update', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit row' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Groceries');
    fireEvent.click(screen.getByRole('button', { name: 'Complete edit' }));
    expect(screen.getByRole('status')).toHaveTextContent('Transaction updated.');
  });

  it('opens delete confirmation and announces deletion outcomes', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Delete row' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Groceries');
    fireEvent.click(screen.getByRole('button', { name: 'Complete delete' }));
    expect(screen.getByRole('status')).toHaveTextContent('Transaction deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete row' }));
    fireEvent.click(screen.getByRole('button', { name: 'Already deleted' }));
    expect(screen.getByRole('status')).toHaveTextContent('That transaction was already deleted.');
  });

  it('auto-dismisses update and delete status messages after four seconds', () => {
    vi.useFakeTimers();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit row' }));
    fireEvent.click(screen.getByRole('button', { name: 'Complete edit' }));
    expect(screen.getByRole('status')).toHaveTextContent('Transaction updated.');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete row' }));
    fireEvent.click(screen.getByRole('button', { name: 'Complete delete' }));
    expect(screen.getByRole('status')).toHaveTextContent('Transaction deleted.');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
