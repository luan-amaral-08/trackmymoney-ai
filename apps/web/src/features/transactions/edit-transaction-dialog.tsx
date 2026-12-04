import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiError } from '@/lib/api/unwrap';
import { queryKeys } from '@/lib/query-keys';
import { useAccounts, useCategories, useUpdateTransaction } from './hooks';
import { TransactionFormFields } from './transaction-form-fields';
import { hasChanges, toUpdateBody, transactionFormSchema, valuesFromTransaction } from './transaction-form';
import type { Transaction } from './transaction-form';
import type { TransactionFormValues } from './transaction-form';

type Props = {
  transaction: Transaction;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

export function EditTransactionDialog({ transaction, open, onOpenChange, onSaved }: Props) {
  const accounts = useAccounts();
  const categories = useCategories();
  const mutation = useUpdateTransaction();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const session = useRef({ open: false, id: '' });
  const [original, setOriginal] = useState(transaction);
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: valuesFromTransaction(transaction),
  });
  const { control, reset, setValue } = form;
  const [type, amount, description, merchant, accountId, categoryId, date] = useWatch({
    control,
    name: ['type', 'amount', 'description', 'merchant', 'accountId', 'categoryId', 'date'],
  });
  const values: TransactionFormValues = { type, amount, description, merchant, accountId, categoryId, date };
  const hasFormChanges = hasChanges(original, values);
  const loading = accounts.isPending || categories.isPending;
  const failed = accounts.isError || categories.isError;

  useEffect(() => {
    if (open && (!session.current.open || session.current.id !== transaction.id)) {
      setOriginal(transaction);
      reset(valuesFromTransaction(transaction));
    }
    session.current = { open, id: transaction.id };
  }, [open, transaction, reset]);

  async function submit(valuesToSave: TransactionFormValues) {
    if (inFlight.current) return;
    const body = toUpdateBody(original, valuesToSave);
    if (Object.keys(body).length === 0) return;
    inFlight.current = true;
    form.clearErrors('root.server');
    try {
      await mutation.mutateAsync({ id: original.id, body });
    } catch (error) {
      let message = 'Could not save the transaction. Please try again.';
      if (error instanceof ApiError) {
        if (error.status === 400) message = error.message || 'Please check the information you entered.';
        if (error.status === 404) {
          message = 'This transaction no longer exists. The list was refreshed.';
          void queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
        }
        if (error.status === 429) message = 'Too many requests. Please wait a moment.';
      }
      form.setError('root.server', { type: 'server', message });
      return;
    } finally {
      inFlight.current = false;
    }
    onSaved();
    onOpenChange(false);
  }

  const currentCategory = categories.data?.find((item) => item.id === original.categoryId);
  const archivedCategory = currentCategory && currentCategory.archivedAt !== null ? currentCategory : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit transaction</DialogTitle>
          <DialogDescription>Update the transaction details.</DialogDescription>
        </DialogHeader>
        {loading && <p role="status">Loading accounts and categories…</p>}
        {failed && (
          <div role="alert">
            <p>Could not load accounts or categories.</p>
            <Button type="button" variant="outline" onClick={() => {
              if (accounts.isError) void accounts.refetch();
              if (categories.isError) void categories.refetch();
            }}>Try again</Button>
          </div>
        )}
        <form className="space-y-4" noValidate onSubmit={(event) => void form.handleSubmit(submit)(event)}>
          <TransactionFormFields
            form={form}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            additionalCategory={archivedCategory}
            idPrefix="edit"
            showNoCategories={!loading && !failed}
            onTypeChange={(value) => {
              setValue('type', value, { shouldDirty: true, shouldValidate: true });
              setValue('categoryId', '', { shouldDirty: true, shouldValidate: true });
            }}
          />
          {form.formState.errors.root?.server?.message && (
            <Alert variant="destructive">{form.formState.errors.root.server.message}</Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!hasFormChanges || loading || failed || mutation.isPending || form.formState.isSubmitting}>
              {mutation.isPending || form.formState.isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
