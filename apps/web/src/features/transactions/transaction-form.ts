import { z } from 'zod';
import { amountErrorMessage, parseAmount } from '@/lib/amount';
import type { components } from '@/lib/api/schema';
import { isCalendarDay } from './filters';

type Account = components['schemas']['AccountResponseDto'];
type Category = components['schemas']['CategoryResponseDto'];
export type CreateTransactionBody = components['schemas']['CreateTransactionDto'];

export const transactionFormSchema = z.object({
  type: z.enum(['EXPENSE', 'INCOME'], { error: 'Select a type.' }),
  amount: z.string().superRefine((value, ctx) => {
    const result = parseAmount(value);
    if (!result.ok) ctx.addIssue({ code: 'custom', message: amountErrorMessage(result.reason) });
  }),
  description: z.string().refine((value) => value.trim().length > 0 && value.trim().length <= 200, 'Enter a description of 1 to 200 characters.'),
  merchant: z.string().refine((value) => value.trim().length <= 80, 'Merchant must be at most 80 characters.'),
  accountId: z.string().uuid('Select a valid account.'),
  categoryId: z.string().refine((value) => value.length > 0, 'Select a category.').pipe(z.string().uuid('Select a valid category.')),
  date: z.string().refine(isCalendarDay, 'Enter a valid date.'),
});

export type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export function defaultFormValues({ accounts, today }: { accounts: Account[]; today: string }): TransactionFormValues {
  return {
    type: 'EXPENSE', amount: '', description: '', merchant: '',
    accountId: (accounts.find((account) => account.isDefault) ?? accounts[0])?.id ?? '',
    categoryId: '', date: today,
  };
}

export function toCreateBody(values: TransactionFormValues): CreateTransactionBody {
  const amount = parseAmount(values.amount);
  if (!amount.ok) throw new Error(amountErrorMessage(amount.reason));
  const merchant = values.merchant.trim();
  return {
    accountId: values.accountId,
    categoryId: values.categoryId,
    amountCents: amount.cents,
    description: values.description.trim(),
    ...(merchant ? { merchant } : {}),
    date: values.date,
  };
}

export function categoriesForType(categories: Category[], type: TransactionFormValues['type']): Category[] {
  return categories.filter((category) => category.type === type && category.archivedAt === null)
    .sort((a, b) => a.name.localeCompare(b.name));
}
