import { useRef, useState } from 'react';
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
import { formatMoney } from '@/lib/format';
import { useDeleteAccount } from './hooks';
import type { components } from '@/lib/api/schema';

type Account = components['schemas']['AccountResponseDto'];

type Props = {
  account: Account;
  balanceCents: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
  onAlreadyDeleted: () => void;
};

export function DeleteAccountDialog({
  account,
  balanceCents,
  open,
  onOpenChange,
  onDeleted,
  onAlreadyDeleted,
}: Props) {
  const mutation = useDeleteAccount();
  const inFlight = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setErrorMessage(undefined);
    try {
      await mutation.mutateAsync(account.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        onAlreadyDeleted();
        onOpenChange(false);
      } else if (error instanceof ApiError && error.status === 409) {
        setErrorMessage("This account has transactions, so it can't be deleted.");
      } else {
        setErrorMessage('Could not delete the account. Please try again.');
      }
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    onDeleted();
    onOpenChange(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete account?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{account.name}</span>
            <span className="block">{formatMoney(balanceCents, account.currency)}</span>
            <span className="mt-2 block">This cannot be undone.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorMessage && <Alert variant="destructive" role="alert">{errorMessage}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={() => void remove()} disabled={mutation.isPending}>
            {mutation.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
