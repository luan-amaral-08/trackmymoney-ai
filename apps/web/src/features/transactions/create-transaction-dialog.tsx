import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiError } from '@/lib/api/unwrap';
import { todayLocalDay } from '@/lib/period';
import { useAccounts, useCategories, useCreateTransaction } from './hooks';
import { useConfirmAiTransaction } from '@/features/ai/hooks';
import { proposalHints, proposalToFormValues, toConfirmBody, type AiSuggestion } from '@/features/ai/proposal';
import { categoriesForType, defaultFormValues, toCreateBody, transactionFormSchema } from './transaction-form';
import { TransactionFormFields } from './transaction-form-fields';
import type { TransactionFormValues } from './transaction-form';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  suggestion?: AiSuggestion;
  initialValues?: TransactionFormValues;
};

export function CreateTransactionDialog({ open, onOpenChange, onCreated, suggestion, initialValues }: Props) {
  const accounts = useAccounts();
  const categories = useCategories();
  const mutation = useCreateTransaction();
  const confirmMutation = useConfirmAiTransaction();
  const [expired, setExpired] = useState(false);
  const inFlight = useRef(false);
  const session = useRef(0);
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: defaultFormValues({ accounts: [], today: todayLocalDay() }),
  });
  const { reset, getValues, setValue } = form;

  useEffect(() => {
    if (open) {
      if (suggestion) {
        reset(proposalToFormValues(suggestion.proposal, { accounts: accounts.data ?? [], today: todayLocalDay() }));
      } else {
        reset(initialValues ?? defaultFormValues({ accounts: accounts.data ?? [], today: todayLocalDay() }));
      }
    }
    // Account data may arrive after opening; initialize it separately without clearing edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  useEffect(() => {
    if (open && accounts.data && !getValues('accountId')) {
      setValue('accountId', defaultFormValues({ accounts: accounts.data, today: todayLocalDay() }).accountId);
    }
  }, [open, accounts.data, getValues, setValue]);

  const errors = form.formState.errors;
  const loading = accounts.isPending || categories.isPending;
  const failed = accounts.isError || categories.isError;
  const hints = suggestion ? proposalHints(suggestion.proposal) : { amount: false, category: false };

  function changeOpen(next: boolean) {
    if (next) setExpired(false);
    if (!next) {
      session.current += 1;
      reset(initialValues ?? defaultFormValues({ accounts: accounts.data ?? [], today: todayLocalDay() }));
    }
    onOpenChange(next);
  }

  async function submit(values: TransactionFormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    const currentSession = session.current;
    form.clearErrors('root.server');
    try {
      const clockExpired = suggestion && (
        Date.now() >= new Date(suggestion.expiresAt).getTime() - 10_000
      );
      if (clockExpired) setExpired(true);
      if (suggestion && !expired && !clockExpired) {
        try {
          await confirmMutation.mutateAsync(toConfirmBody(values, suggestion.proposalToken));
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.status === 400 &&
            error.message === 'This AI suggestion expired or is invalid. Please create it again.'
          ) {
            setExpired(true);
            await mutation.mutateAsync(toCreateBody(values));
          } else {
            throw error;
          }
        }
      } else {
        await mutation.mutateAsync(toCreateBody(values));
      }
    } catch (error) {
      if (session.current !== currentSession) return;
      let message = 'Could not save the transaction. Please try again.';
      if (error instanceof ApiError) {
        if (error.status === 400) message = error.message || 'Please check the information you entered.';
        if (error.status === 404) {
          message = 'The account or category no longer exists. The lists were refreshed.';
          void accounts.refetch();
          void categories.refetch();
        }
        if (error.status === 429) message = 'Too many requests. Please wait a moment.';
      }
      form.setError('root.server', { type: 'server', message });
      return;
    } finally {
      inFlight.current = false;
    }
    onCreated();
    if (session.current === currentSession) changeOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{suggestion ? 'Review AI suggestion' : 'Add transaction'}</DialogTitle>
          <DialogDescription>Enter the transaction details.</DialogDescription>
        </DialogHeader>
        {suggestion && !expired && (
          <Alert>
            <p>AI suggestion: please review every field before saving.</p>
            {suggestion.warnings.length > 0 && (
              <ul className="list-disc pl-5">
                {suggestion.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            )}
          </Alert>
        )}
        {expired && (
          <Alert>This suggestion expired, so it will be saved as a regular transaction.</Alert>
        )}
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
            idPrefix="create"
            showNoCategories={!loading && !failed}
            amountHint={hints.amount}
            categoryHint={hints.category}
            onTypeChange={(value) => {
              setValue('type', value, { shouldDirty: true, shouldValidate: true });
              if (!categoriesForType(categories.data ?? [], value).some((item) => item.id === getValues('categoryId'))) {
                setValue('categoryId', '', { shouldDirty: true });
              }
            }}
          />
          {errors.root?.server?.message && <Alert variant="destructive">{errors.root.server.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={loading || failed || mutation.isPending || confirmMutation.isPending || form.formState.isSubmitting}>
              {mutation.isPending || confirmMutation.isPending || form.formState.isSubmitting ? 'Saving…' : 'Save transaction'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
