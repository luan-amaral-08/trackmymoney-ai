import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/unwrap';
import { formatCentsForInput, parseSignedAmount } from '@/lib/amount';
import { formatMoney } from '@/lib/format';
import { useAccounts } from '@/features/transactions/hooks';
import { accountFormSchema, defaultAccountValues, hasAccountChanges, toCreateAccountBody, toUpdateAccountBody } from './account-form';
import { useCreateAccount, useUpdateAccount } from './hooks';
import type { AccountFormValues } from './account-form';
import type { components } from '@/lib/api/schema';

type Account = components['schemas']['AccountResponseDto'];

type Props = {
  account?: Account;
  accounts: Account[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (created: boolean) => void;
};

export function AccountDialog({ account, accounts, open, onOpenChange, onSaved }: Props) {
  const accountsQuery = useAccounts();
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();
  const inFlight = useRef(false);
  const currency = account?.currency ?? accounts[0]?.currency ?? 'EUR';
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: account
      ? { name: account.name, openingBalance: formatCentsForInput(account.openingBalanceCents) }
      : defaultAccountValues(),
  });
  const { control, register, reset } = form;
  const [name, openingBalance] = useWatch({ control, name: ['name', 'openingBalance'] });
  const values: AccountFormValues = { name, openingBalance };
  const changed = account ? hasAccountChanges(account, values) : true;

  useEffect(() => {
    if (!open) return;
    if (account) {
      reset({ name: account.name, openingBalance: formatCentsForInput(account.openingBalanceCents) });
    } else {
      reset(defaultAccountValues());
    }
  }, [open, account, reset]);

  function close(nextOpen: boolean) {
    if (!nextOpen) {
      reset(defaultAccountValues());
      form.clearErrors();
    }
    onOpenChange(nextOpen);
  }

  async function submit(valuesToSave: AccountFormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    form.clearErrors('root.server');
    try {
      if (account) {
        await updateMutation.mutateAsync({
          id: account.id,
          body: toUpdateAccountBody(account, valuesToSave),
        });
      } else {
        await createMutation.mutateAsync(toCreateAccountBody(valuesToSave, currency));
      }
    } catch (error) {
      let message = 'Could not save the account. Please try again.';
      if (error instanceof ApiError) {
        if (error.status === 400) message = error.message || 'Please check the information you entered.';
        if (error.status === 409) message = error.message;
        if (error.status === 404) {
          message = 'This account no longer exists. The list was refreshed.';
          void accountsQuery.refetch();
        }
        if (error.status === 429) message = 'Too many requests. Please wait a moment.';
      }
      form.setError('root.server', { type: 'server', message });
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    onSaved(!account);
    close(false);
  }

  const parsed = openingBalance.trim() === '' ? { ok: true as const, cents: 0 } : parseSignedAmount(openingBalance);
  const preview = parsed.ok && /^[A-Z]{3}$/.test(currency)
    ? `= ${formatMoney(parsed.cents, currency)}`
    : undefined;
  const pending = createMutation.isPending || updateMutation.isPending || form.formState.isSubmitting;
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{account ? 'Edit account' : 'Add account'}</DialogTitle>
          <DialogDescription>{account ? 'Update the account details.' : 'Enter the account details.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(event) => void form.handleSubmit(submit)(event)}>
          <div className="space-y-2">
            <label htmlFor="account-name">Name</label>
            <Input id="account-name" autoComplete="off" aria-invalid={Boolean(errors.name)} {...register('name')} />
            {errors.name?.message && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="account-opening-balance">Opening balance</label>
            <Input id="account-opening-balance" inputMode="decimal" autoComplete="off" placeholder="0.00"
              aria-invalid={Boolean(errors.openingBalance)} {...register('openingBalance')} />
            {preview && <p>{preview}</p>}
            {errors.openingBalance?.message && <p className="text-sm text-destructive">{errors.openingBalance.message}</p>}
            {account && <p className="text-sm text-muted-foreground">Changing the opening balance changes this account's balance.</p>}
          </div>
          <div className="space-y-2">
            <span className="block text-sm font-medium">Currency</span>
            <p>{currency}</p>
            <p className="text-sm text-muted-foreground">The currency can't be changed after the account is created.</p>
          </div>
          {errors.root?.server?.message && <Alert variant="destructive" role="alert">{errors.root.server.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" disabled={!changed || pending}>
              {pending ? 'Saving…' : account ? 'Save' : 'Save account'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
