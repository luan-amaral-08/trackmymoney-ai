import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { parseAmount } from '@/lib/amount';
import { ApiError } from '@/lib/api/unwrap';
import { formatMoney } from '@/lib/format';
import { todayLocalDay } from '@/lib/period';
import { useAccounts, useCategories, useCreateTransaction } from './hooks';
import { categoriesForType, defaultFormValues, toCreateBody, transactionFormSchema } from './transaction-form';
import type { TransactionFormValues } from './transaction-form';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
};

export function CreateTransactionDialog({ open, onOpenChange, onCreated }: Props) {
  const accounts = useAccounts();
  const categories = useCategories();
  const mutation = useCreateTransaction();
  const inFlight = useRef(false);
  const session = useRef(0);
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: defaultFormValues({ accounts: [], today: todayLocalDay() }),
  });
  const { reset, getValues, setValue, control } = form;

  useEffect(() => {
    if (open) {
      reset(defaultFormValues({ accounts: accounts.data ?? [], today: todayLocalDay() }));
    }
    // Account data may arrive after opening; initialize it separately without clearing edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  useEffect(() => {
    if (open && accounts.data && !getValues('accountId')) {
      setValue('accountId', defaultFormValues({ accounts: accounts.data, today: todayLocalDay() }).accountId);
    }
  }, [open, accounts.data, getValues, setValue]);

  const type = useWatch({ control, name: 'type' });
  const amount = useWatch({ control, name: 'amount' });
  const accountId = useWatch({ control, name: 'accountId' });
  const categoryId = useWatch({ control, name: 'categoryId' });
  const availableCategories = categoriesForType(categories.data ?? [], type);
  const account = accounts.data?.find((item) => item.id === accountId);
  const parsedAmount = parseAmount(amount);
  const errors = form.formState.errors;
  const loading = accounts.isPending || categories.isPending;
  const failed = accounts.isError || categories.isError;

  function changeOpen(next: boolean) {
    if (!next) {
      session.current += 1;
      reset(defaultFormValues({ accounts: accounts.data ?? [], today: todayLocalDay() }));
    }
    onOpenChange(next);
  }

  async function submit(values: TransactionFormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    const currentSession = session.current;
    form.clearErrors('root.server');
    try {
      await mutation.mutateAsync(toCreateBody(values));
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
          <DialogTitle>Add transaction</DialogTitle>
          <DialogDescription>Enter the transaction details.</DialogDescription>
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
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Type</legend>
            <RadioGroup value={type} onValueChange={(value) => {
              if (value !== 'EXPENSE' && value !== 'INCOME') return;
              setValue('type', value, { shouldDirty: true, shouldValidate: true });
              if (!categoriesForType(categories.data ?? [], value).some((item) => item.id === getValues('categoryId'))) {
                setValue('categoryId', '', { shouldDirty: true });
              }
            }}>
              <label className="flex items-center gap-2"><RadioGroupItem value="EXPENSE" /> Expense</label>
              <label className="flex items-center gap-2"><RadioGroupItem value="INCOME" /> Income</label>
            </RadioGroup>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="create-amount">Amount</label>
            <Input id="create-amount" inputMode="decimal" autoComplete="off" placeholder="0.00"
              aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'create-amount-error' : undefined}
              {...form.register('amount')} />
            {parsedAmount.ok && account && <p>= {formatMoney(parsedAmount.cents, account.currency)}</p>}
            {errors.amount?.message && <p id="create-amount-error" className="text-sm text-destructive">{errors.amount.message}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="create-description">Description</label>
            <Input id="create-description" aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? 'create-description-error' : undefined} {...form.register('description')} />
            {errors.description?.message && <p id="create-description-error" className="text-sm text-destructive">{errors.description.message}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="create-merchant">Merchant (optional)</label>
            <Input id="create-merchant" aria-invalid={Boolean(errors.merchant)}
              aria-describedby={errors.merchant ? 'create-merchant-error' : undefined} {...form.register('merchant')} />
            {errors.merchant?.message && <p id="create-merchant-error" className="text-sm text-destructive">{errors.merchant.message}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="create-date">Date</label>
            <Input id="create-date" type="date" aria-invalid={Boolean(errors.date)}
              aria-describedby={errors.date ? 'create-date-error' : undefined} {...form.register('date')} />
            {errors.date?.message && <p id="create-date-error" className="text-sm text-destructive">{errors.date.message}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="create-category">Category</label>
            <Select value={categoryId || null} onValueChange={(value) => setValue('categoryId', value ?? '', { shouldDirty: true, shouldValidate: true })}>
              <SelectTrigger id="create-category" className="w-full" aria-invalid={Boolean(errors.categoryId)}
                aria-describedby={errors.categoryId ? 'create-category-error' : undefined}>
                <SelectValue>{availableCategories.find((item) => item.id === categoryId)?.name ?? 'Select a category'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {availableCategories.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!loading && !failed && availableCategories.length === 0 && <p>No categories for this type</p>}
            {errors.categoryId?.message && <p id="create-category-error" className="text-sm text-destructive">{errors.categoryId.message}</p>}
          </div>
          {(accounts.data?.length ?? 0) > 1 && (
            <div className="space-y-2">
              <label htmlFor="create-account">Account</label>
              <Select value={accountId || null} onValueChange={(value) => setValue('accountId', value ?? '', { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger id="create-account" className="w-full" aria-invalid={Boolean(errors.accountId)}
                  aria-describedby={errors.accountId ? 'create-account-error' : undefined}>
                  <SelectValue>{account?.name ?? 'Select an account'}</SelectValue>
                </SelectTrigger>
                <SelectContent>{accounts.data?.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {errors.accountId?.message && <p id="create-account-error" className="text-sm text-destructive">{errors.accountId.message}</p>}
          {errors.root?.server?.message && <Alert variant="destructive">{errors.root.server.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={loading || failed || mutation.isPending || form.formState.isSubmitting}>
              {mutation.isPending || form.formState.isSubmitting ? 'Saving…' : 'Save transaction'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
