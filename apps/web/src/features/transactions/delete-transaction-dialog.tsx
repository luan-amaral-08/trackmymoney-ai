import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/unwrap';
import { formatDay, formatSignedMoney } from '@/lib/format';
import { queryKeys } from '@/lib/query-keys';
import { useAccounts, useDeleteTransaction } from './hooks';
import type { Transaction } from './transaction-form';

type Props = {
  transaction: Transaction;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
  onAlreadyDeleted: () => void;
};

export function DeleteTransactionDialog({ transaction, open, onOpenChange, onDeleted, onAlreadyDeleted }: Props) {
  const accounts = useAccounts();
  const mutation = useDeleteTransaction();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const currency = accounts.data?.find((item) => item.id === transaction.accountId)?.currency ?? 'EUR';
  const [errorMessage, setErrorMessage] = useState<string | undefined>();

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setErrorMessage(undefined);
    try {
      await mutation.mutateAsync(transaction.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
        onAlreadyDeleted();
        onOpenChange(false);
        return;
      }
      setErrorMessage('Could not delete the transaction. Please try again.');
      return;
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
    onDeleted();
    onOpenChange(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{transaction.description}</span>
            <span className="block">{formatSignedMoney(transaction.type, transaction.amountCents, currency)}</span>
            <span className="block">{formatDay(transaction.date)}</span>
            <span className="mt-2 block">This cannot be undone.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending || submitting}>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={() => void remove()} disabled={mutation.isPending || submitting}>
            {mutation.isPending || submitting ? 'Deleting…' : 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
