import { formatCentsForInput } from '@/lib/amount';
import type { components } from '@/lib/api/schema';
import { toCreateBody, type TransactionFormValues } from '@/features/transactions/transaction-form';

export type Proposal = Omit<components['schemas']['ProposalDto'], 'amountCents'> & {
  amountCents: number | string | null;
};
type Account = Pick<components['schemas']['AccountResponseDto'], 'id' | 'isDefault'>;

export type AiSuggestion = {
  proposal: Proposal;
  warnings: string[];
  proposalToken: string;
  expiresAt: string;
};

export function proposalToFormValues(
  proposal: Proposal,
  options: { accounts: Account[]; today: string },
): TransactionFormValues {
  let amount = '';
  if (proposal.amountCents !== null) {
    const cents = typeof proposal.amountCents === 'number'
      ? proposal.amountCents
      : Number(proposal.amountCents);
    if (Number.isFinite(cents)) amount = formatCentsForInput(cents);
  }
  const defaultAccount = options.accounts.find((account) => account.isDefault) ?? options.accounts[0];
  return {
    type: proposal.type,
    amount,
    description: proposal.description,
    merchant: proposal.merchant ?? '',
    accountId: proposal.accountId ?? defaultAccount?.id ?? '',
    categoryId: proposal.categoryId ?? '',
    date: proposal.date ?? options.today,
  };
}

export function proposalHints(proposal: Proposal): { amount: boolean; category: boolean } {
  return {
    amount: proposal.amountCents === null,
    category: proposal.categoryId === null,
  };
}

export function toConfirmBody(values: TransactionFormValues, proposalToken: string) {
  const body = toCreateBody(values);
  return { ...body, proposalToken };
}
