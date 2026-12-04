import { TransactionFiltersBar } from '@/features/transactions/transaction-filters-bar';
import { DeleteTransactionDialog } from '@/features/transactions/delete-transaction-dialog';
import { EditTransactionDialog } from '@/features/transactions/edit-transaction-dialog';
import { TransactionsPagination } from '@/features/transactions/transactions-pagination';
import { TransactionsTable } from '@/features/transactions/transactions-table';
import type { Transaction } from '@/features/transactions/transaction-form';

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(() => searchParams.get('new') === '1');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('new');
        return next;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => () => {
    if (timer.current !== undefined) clearTimeout(timer.current);
  }, []);

  function announce(message: string) {
    setStatus(message);
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(null), 4000);
  }

  return (
    <div className="space-y-6">
      <title>Transactions · TrackMyMoney AI</title>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Button onClick={() => setOpen(true)}>Add transaction</Button>
      </div>
      {status && <p role="status">{status}</p>}
      <TransactionFiltersBar />
      <TransactionsTable
        onAddTransaction={() => setOpen(true)}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      <TransactionsPagination />
      <CreateTransactionDialog open={open} onOpenChange={setOpen} onCreated={() => announce('Transaction added.')} />
      {editing && (
        <EditTransactionDialog
          transaction={editing}
          open
          onOpenChange={(next) => { if (!next) setEditing(null); }}
          onSaved={() => { setEditing(null); announce('Transaction updated.'); }}
        />
      )}
      {deleting && (
        <DeleteTransactionDialog
          transaction={deleting}
          open
          onOpenChange={(next) => { if (!next) setDeleting(null); }}
          onDeleted={() => { setDeleting(null); announce('Transaction deleted.'); }}
          onAlreadyDeleted={() => { setDeleting(null); announce('That transaction was already deleted.'); }}
        />
      )}
    </div>
  );
}
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { CreateTransactionDialog } from '@/features/transactions/create-transaction-dialog';
