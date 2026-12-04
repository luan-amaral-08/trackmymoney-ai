import { z } from 'zod';
import { amountErrorMessage, formatCentsForInput, parseAmount } from '@/lib/amount';
import type { components } from '@/lib/api/schema';
import { isCalendarDay } from './filters';

type Account = components['schemas']['AccountResponseDto'];
type Category = components['schemas']['CategoryResponseDto'];
export type CreateTransactionBody = components['schemas']['CreateTransactionDto'];
export type UpdateTransactionBody = components['schemas']['UpdateTransactionDto'];
export type Transaction = components['schemas']['TransactionResponseDto'];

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

export function valuesFromTransaction(transaction: Transaction): TransactionFormValues {
  return {
    type: transaction.type,
    amount: formatCentsForInput(transaction.amountCents),
    description: transaction.description,
    merchant: transaction.merchant ?? '',
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
    date: transaction.date.slice(0, 10),
  };
}

export function toUpdateBody(
  original: Transaction,
  values: TransactionFormValues,
): UpdateTransactionBody {
  const body: UpdateTransactionBody = {};
  const amount = parseAmount(values.amount);
  if (amount.ok && amount.cents !== original.amountCents) body.amountCents = amount.cents;

  const description = values.description.trim();
  if (description !== original.description.trim()) body.description = description;

  const merchant = values.merchant.trim();
  if (!merchant && original.merchant !== null) body.merchant = null;
  else if (merchant && merchant !== (original.merchant ?? '').trim()) body.merchant = merchant;

  if (values.date !== original.date.slice(0, 10)) body.date = values.date;
  if (values.accountId !== original.accountId) body.accountId = values.accountId;
  if (values.categoryId !== original.categoryId) body.categoryId = values.categoryId;
  return body;
}

export function hasChanges(original: Transaction, values: TransactionFormValues): boolean {
  return Object.keys(toUpdateBody(original, values)).length > 0;
}

export function categoriesForType(categories: Category[], type: TransactionFormValues['type']): Category[] {
  return categories.filter((category) => category.type === type && category.archivedAt === null)
    .sort((a, b) => a.name.localeCompare(b.name));
}
