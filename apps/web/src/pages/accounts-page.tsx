import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AccountDialog } from '@/features/accounts/account-dialog';
import { DeleteAccountDialog } from '@/features/accounts/delete-account-dialog';
import { AccountRowActions } from '@/features/accounts/account-row-actions';
import { useSetDefaultAccount } from '@/features/accounts/hooks';
import { useAccounts } from '@/features/transactions/hooks';
import { useSummary } from '@/features/dashboard/hooks';
import { formatMoney } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import { useTransientMessage } from '@/lib/use-transient-message';
import type { components } from '@/lib/api/schema';

type Account = components['schemas']['AccountResponseDto'];

export function AccountsPage() {
  const accountsQuery = useAccounts();
  const summaryQuery = useSummary(resolvePeriod('this-month'));
  const defaultMutation = useSetDefaultAccount();
  const { message, announce } = useTransientMessage();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [actionError, setActionError] = useState<string>();
  const accounts = accountsQuery.data ?? [];
  const balances = new Map((summaryQuery.data?.balances ?? []).map((balance) => [balance.accountId, balance.balanceCents]));

  async function setDefault(account: Account) {
    setActionError(undefined);
    try {
      await defaultMutation.mutateAsync(account.id);
      announce('Default account changed.');
    } catch {
      setActionError('Could not change the default account. Please try again.');
    }
  }

  return (
    <div className="space-y-6">
      <title>Accounts · TrackMyMoney AI</title>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <Button onClick={() => setCreating(true)}>Add account</Button>
      </div>
      {message && <p role="status">{message}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {accountsQuery.isPending ? (
        <div role="status" aria-label="Loading accounts" className="space-y-2">
          {[0, 1, 2].map((row) => <div key={row} className="h-12 rounded-md bg-muted" />)}
        </div>
      ) : accountsQuery.isError ? (
        <div role="alert">
          <p>Could not load accounts.</p>
          <Button type="button" variant="outline" onClick={() => void accountsQuery.refetch()}>Try again</Button>
        </div>
      ) : accounts.length === 0 ? (
        <p>No accounts yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {accounts.map((account) => {
            const balance = balances.get(account.id);
            return (
              <li key={account.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="min-w-0 flex-1 truncate font-medium">{account.name}</span>
                {account.isDefault && <Badge>Default</Badge>}
                <span>{account.currency}</span>
                <span className="min-w-28 text-right" aria-label={`Current balance for ${account.name}`}>
                  {summaryQuery.isPending || summaryQuery.isError || balance === undefined
                    ? '—'
                    : formatMoney(balance, account.currency)}
                </span>
                <AccountRowActions
                  name={account.name}
                  isDefault={account.isDefault}
                  disabled={defaultMutation.isPending}
                  onEdit={() => setEditing(account)}
                  onSetDefault={() => void setDefault(account)}
                  onDelete={() => setDeleting(account)}
                />
              </li>
            );
          })}
        </ul>
      )}
      <AccountDialog
        open={creating || Boolean(editing)}
        account={editing ?? undefined}
        accounts={accounts}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        onSaved={(created) => {
          setCreating(false);
          setEditing(null);
          announce(created ? 'Account created.' : 'Account updated.');
        }}
      />
      {deleting && (
        <DeleteAccountDialog
          account={deleting}
          balanceCents={balances.get(deleting.id) ?? deleting.openingBalanceCents}
          open
          onOpenChange={(open) => { if (!open) setDeleting(null); }}
          onDeleted={() => { setDeleting(null); announce('Account deleted.'); }}
          onAlreadyDeleted={() => { setDeleting(null); announce('That account was already deleted.'); }}
        />
      )}
    </div>
  );
}
