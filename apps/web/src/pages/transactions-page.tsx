import { TransactionFiltersBar } from '@/features/transactions/transaction-filters-bar';
import { TransactionsPagination } from '@/features/transactions/transactions-pagination';
import { TransactionsTable } from '@/features/transactions/transactions-table';

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(() => searchParams.get('new') === '1');
  const [added, setAdded] = useState(false);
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

  function created() {
    setAdded(true);
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 4000);
  }

  return (
    <div className="space-y-6">
      <title>Transactions · TrackMyMoney AI</title>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Button onClick={() => setOpen(true)}>Add transaction</Button>
      </div>
      {added && <p role="status">Transaction added.</p>}
      <TransactionFiltersBar />
      <TransactionsTable onAddTransaction={() => setOpen(true)} />
      <TransactionsPagination />
      <CreateTransactionDialog open={open} onOpenChange={setOpen} onCreated={created} />
    </div>
  );
}
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { CreateTransactionDialog } from '@/features/transactions/create-transaction-dialog';
