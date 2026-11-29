import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransactionsPage } from './transactions-page';

vi.mock('@/features/transactions/transaction-filters-bar', () => ({ TransactionFiltersBar: () => null }));
vi.mock('@/features/transactions/transactions-pagination', () => ({ TransactionsPagination: () => null }));
vi.mock('@/features/transactions/transactions-table', () => ({ TransactionsTable: ({ onAddTransaction }: { onAddTransaction: () => void }) => <button onClick={onAddTransaction}>Empty add</button> }));
vi.mock('@/features/transactions/create-transaction-dialog', () => ({
  CreateTransactionDialog: ({ open, onCreated }: { open: boolean; onCreated: () => void }) =>
    open ? <div role="dialog"><button onClick={onCreated}>Complete</button></div> : null,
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
});
