import { describe, expect, it } from 'vitest';
import type { components } from '@/lib/api/schema';
import { categoriesForType, defaultFormValues, toCreateBody, transactionFormSchema } from './transaction-form';

type Account = components['schemas']['AccountResponseDto'];
type Category = components['schemas']['CategoryResponseDto'];
const account: Account = { id: '123e4567-e89b-42d3-a456-426614174000', userId: 'u', name: 'Cash', currency: 'EUR', openingBalanceCents: 0, isDefault: true, createdAt: '', updatedAt: '' };
const category: Category = { id: '123e4567-e89b-42d3-a456-426614174001', userId: 'u', name: 'Food', type: 'EXPENSE', archivedAt: null, color: null, icon: null, createdAt: '' };
const valid = { type: 'EXPENSE' as const, amount: '12,5', description: '  Lunch  ', merchant: '  ', accountId: account.id, categoryId: category.id, date: '2026-02-28' };

describe('transaction form', () => {
  it('accepts valid values without transforming them and creates the request', () => {
    expect(transactionFormSchema.parse(valid)).toEqual(valid);
    expect(toCreateBody(valid)).toEqual({ accountId: account.id, categoryId: category.id, amountCents: 1250, description: 'Lunch', date: '2026-02-28' });
    expect(toCreateBody({ ...valid, merchant: ' Shop ' }).merchant).toBe('Shop');
  });

  it.each([
    ['type', 'OTHER'], ['amount', '0'], ['description', '  '],
    ['description', 'x'.repeat(201)], ['merchant', 'x'.repeat(81)],
    ['accountId', ''], ['categoryId', ''], ['categoryId', 'bad'],
    ['date', '2026-02-30'], ['date', ''],
  ])('rejects invalid %s with a message', (field, value) => {
    const result = transactionFormSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBeTruthy();
  });

  it('uses the default account and filters and sorts categories', () => {
    expect(defaultFormValues({ accounts: [{ ...account, id: 'first', isDefault: false }, account], today: valid.date }).accountId).toBe(account.id);
    expect(categoriesForType([
      category, { ...category, id: 'a', name: 'Alpha' },
      { ...category, id: 'b', type: 'INCOME' },
      { ...category, id: 'c', archivedAt: '2026-01-01' },
    ], 'EXPENSE').map((item) => item.name)).toEqual(['Alpha', 'Food']);
  });
});
