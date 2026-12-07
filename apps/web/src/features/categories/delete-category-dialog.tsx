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
import { useArchiveCategory, useDeleteCategory } from './hooks';
import type { components } from '@/lib/api/schema';

type Category = components['schemas']['CategoryResponseDto'];

type Props = {
  category: Category;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
  onAlreadyDeleted: () => void;
  onArchived: () => void;
};

export function DeleteCategoryDialog({
  category,
  open,
  onOpenChange,
  onDeleted,
  onAlreadyDeleted,
  onArchived,
}: Props) {
  const removeMutation = useDeleteCategory();
  const archiveMutation = useArchiveCategory();
  const inFlight = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [hasTransactions, setHasTransactions] = useState(false);

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setErrorMessage(undefined);
    try {
      await removeMutation.mutateAsync(category.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        onAlreadyDeleted();
        onOpenChange(false);
      } else if (error instanceof ApiError && error.status === 409) {
        setHasTransactions(true);
      } else {
        setErrorMessage('Could not delete the category. Please try again.');
      }
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    onDeleted();
    onOpenChange(false);
  }

  async function archiveInstead() {
    if (inFlight.current) return;
    inFlight.current = true;
    setErrorMessage(undefined);
    try {
      await archiveMutation.mutateAsync(category.id);
    } catch {
      setErrorMessage('Could not archive the category. Please try again.');
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    onArchived();
    onOpenChange(false);
  }

  const pending = removeMutation.isPending || archiveMutation.isPending;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete category?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{category.name}</span>
            <span className="block">{category.type === 'EXPENSE' ? 'Expense' : 'Income'}</span>
            <span className="mt-2 block">This cannot be undone.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {hasTransactions && <Alert variant="destructive" role="alert">This category has transactions, so it can't be deleted. Archive it instead?</Alert>}
        {errorMessage && <Alert variant="destructive" role="alert">{errorMessage}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          {hasTransactions && (
            <Button type="button" onClick={() => void archiveInstead()} disabled={pending}>
              {archiveMutation.isPending ? 'Archiving…' : 'Archive instead'}
            </Button>
          )}
          <Button type="button" variant="destructive" onClick={() => void remove()} disabled={pending}>
            {removeMutation.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
