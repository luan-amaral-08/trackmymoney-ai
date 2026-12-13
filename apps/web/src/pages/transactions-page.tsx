import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { QuickAdd } from '@/features/ai/quick-add';
import type { AiSuggestion } from '@/features/ai/proposal';
import { CreateTransactionDialog } from '@/features/transactions/create-transaction-dialog';
import { DeleteTransactionDialog } from '@/features/transactions/delete-transaction-dialog';
import { EditTransactionDialog } from '@/features/transactions/edit-transaction-dialog';
import { TransactionFiltersBar } from '@/features/transactions/transaction-filters-bar';
import { TransactionsPagination } from '@/features/transactions/transactions-pagination';
import { TransactionsTable } from '@/features/transactions/transactions-table';
import type { Transaction, TransactionFormValues } from '@/features/transactions/transaction-form';
import { defaultFormValues } from '@/features/transactions/transaction-form';
import { todayLocalDay } from '@/lib/period';
import { useTransientMessage } from '@/lib/use-transient-message';

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(() => searchParams.get('new') === '1');
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [initialValues, setInitialValues] = useState<TransactionFormValues | undefined>();
  const [quickText, setQuickText] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const { message: status, announce } = useTransientMessage();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('new');
        return next;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function openManual(description = '') {
    setSuggestion(null);
    setInitialValues({
      ...defaultFormValues({ accounts: [], today: todayLocalDay() }),
      description,
    });
    setOpen(true);
  }

  function changeDialogOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setSuggestion(null);
      setInitialValues(undefined);
      window.setTimeout(() => quickInputRef.current?.focus(), 0);
    }
  }

  function created() {
    setSuggestion(null);
    setInitialValues(undefined);
    setQuickText('');
    announce('Transaction added.');
    window.setTimeout(() => quickInputRef.current?.focus(), 0);
  }

  return (
    <div className="space-y-6">
      <title>Transactions · TrackMyMoney AI</title>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Button onClick={() => openManual()}>Add transaction</Button>
      </div>
      {status && <p role="status">{status}</p>}
      <QuickAdd
        text={quickText}
        onTextChange={setQuickText}
        inputRef={quickInputRef}
        onProposal={(result) => {
          setSuggestion({
            proposal: result.proposal,
            warnings: result.warnings,
            proposalToken: result.proposalToken,
            expiresAt: result.expiresAt,
          });
          setInitialValues(undefined);
          setOpen(true);
        }}
        onAddManually={(text) => openManual(text)}
      />
      <TransactionFiltersBar />
      <TransactionsTable
        onAddTransaction={() => openManual()}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      <TransactionsPagination />
      <CreateTransactionDialog
        open={open}
        onOpenChange={changeDialogOpen}
        onCreated={created}
        suggestion={suggestion ?? undefined}
        initialValues={initialValues}
      />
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
