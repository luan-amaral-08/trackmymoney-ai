import { z } from 'zod';
import { parseSignedAmount } from '@/lib/amount';
import type { components } from '@/lib/api/schema';

type Account = components['schemas']['AccountResponseDto'];
export type CreateAccountBody = components['schemas']['CreateAccountDto'];
export type UpdateAccountBody = components['schemas']['UpdateAccountDto'];

export const accountFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter an account name.').max(60, 'Name must be at most 60 characters.'),
  openingBalance: z.string().superRefine((value, ctx) => {
    const parsed = value.trim() === '' ? { ok: true as const, cents: 0 } : parseSignedAmount(value);
    if (!parsed.ok) {
      ctx.addIssue({
        code: 'custom',
        message: parsed.reason === 'too-large'
          ? 'Opening balance must not exceed 20,000,000.00.'
          : 'Enter a valid opening balance with up to two decimal places.',
      });
    }
  }),
});

export type AccountFormValues = z.infer<typeof accountFormSchema>;

export function defaultAccountValues(): AccountFormValues {
  return { name: '', openingBalance: '' };
}

function openingBalanceCents(value: string): number {
  if (value.trim() === '') return 0;
  const parsed = parseSignedAmount(value);
  if (!parsed.ok) throw new Error('Opening balance must be valid before building an account body.');
  return parsed.cents;
}

export function toCreateAccountBody(values: AccountFormValues, currency: string): CreateAccountBody {
  const cents = openingBalanceCents(values.openingBalance);
  return {
    name: values.name.trim(),
    currency,
    ...(cents === 0 ? {} : { openingBalanceCents: cents }),
  };
}

export function toUpdateAccountBody(original: Account, values: AccountFormValues): UpdateAccountBody {
  const body: UpdateAccountBody = {};
  const name = values.name.trim();
  if (name !== original.name.trim()) body.name = name;
  const cents = openingBalanceCents(values.openingBalance);
  if (cents !== original.openingBalanceCents) body.openingBalanceCents = cents;
  return body;
}

export function hasAccountChanges(original: Account, values: AccountFormValues): boolean {
  const parsed = values.openingBalance.trim() === ''
    ? { ok: true as const, cents: 0 }
    : parseSignedAmount(values.openingBalance);
  return parsed.ok && (
    values.name.trim() !== original.name.trim()
    || parsed.cents !== original.openingBalanceCents
  );
}
