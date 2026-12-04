import { describe, expect, it, vi } from 'vitest';
import type { components } from '@/lib/api/schema';
import { categoriesForType, defaultFormValues, hasChanges, toCreateBody, toUpdateBody, transactionFormSchema, valuesFromTransaction } from './transaction-form';
import type { Transaction } from './transaction-form';

type Account = components['schemas']['AccountResponseDto'];
type Category = components['schemas']['CategoryResponseDto'];
const account: Account = { id: '123e4567-e89b-42d3-a456-426614174000', userId: 'u', name: 'Cash', currency: 'EUR', openingBalanceCents: 0, isDefault: true, createdAt: '', updatedAt: '' };
const category: Category = { id: '123e4567-e89b-42d3-a456-426614174001', userId: 'u', name: 'Food', type: 'EXPENSE', archivedAt: null, color: null, icon: null, createdAt: '' };
const valid = { type: 'EXPENSE' as const, amount: '12,5', description: '  Lunch  ', merchant: '  ', accountId: account.id, categoryId: category.id, date: '2026-02-28' };
const original: Transaction = {
  id: '123e4567-e89b-42d3-a456-426614174003',
  userId: 'user',
  type: 'EXPENSE',
  source: 'MANUAL',
  accountId: account.id,
  categoryId: category.id,
  amountCents: 1250,
  description: 'Lunch',
  merchant: 'Cafe',
  date: '2026-02-28T00:00:00.000Z',
  createdAt: '',
  updatedAt: '',
  category: { id: category.id, name: category.name, color: null, icon: null },
  account: { id: account.id, name: account.name },
};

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

  it('maps transactions to form values using the timestamp day without timezone conversion', () => {
    try {
      vi.stubEnv('TZ', 'Pacific/Kiritimati');
      const first = valuesFromTransaction({ ...original, date: '2026-02-28T00:00:00.000Z', merchant: null });
      vi.stubEnv('TZ', 'America/Los_Angeles');
      const second = valuesFromTransaction({ ...original, date: '2026-02-28T00:00:00.000Z', merchant: null });
      expect(first.date).toBe('2026-02-28');
      expect(second.date).toBe(first.date);
      expect(first.amount).toBe('12.50');
      expect(first.merchant).toBe('');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ['amount', { amount: '13' }, { amountCents: 1300 }],
    ['description', { description: 'Updated' }, { description: 'Updated' }],
    ['merchant', { merchant: 'Shop' }, { merchant: 'Shop' }],
    ['date', { date: '2026-03-01' }, { date: '2026-03-01' }],
    ['account', { accountId: '123e4567-e89b-42d3-a456-426614174004' }, { accountId: '123e4567-e89b-42d3-a456-426614174004' }],
    ['category', { categoryId: '123e4567-e89b-42d3-a456-426614174005' }, { categoryId: '123e4567-e89b-42d3-a456-426614174005' }],
  ])('only sends the changed %s field', (_field, changed, expected) => {
    expect(toUpdateBody(original, { ...valuesFromTransaction(original), ...changed })).toEqual(expected);
  });

  it('omits unchanged fields and non-patchable transaction properties', () => {
    const values = valuesFromTransaction(original);
    expect(toUpdateBody(original, values)).toEqual({});
    expect(toUpdateBody(original, { ...values, amount: '12,5' })).toEqual({});
    expect(toUpdateBody(original, { ...values, description: '  Lunch  ' })).toEqual({});
    const body = toUpdateBody(original, { ...values, description: 'Changed' });
    expect(body).not.toHaveProperty('type');
    expect(body).not.toHaveProperty('source');
    expect(body).not.toHaveProperty('userId');
  });

  it('clears merchant with null and omits a merchant that remains empty', () => {
    const values = valuesFromTransaction(original);
    expect(toUpdateBody(original, { ...values, merchant: '  ' })).toEqual({ merchant: null });
    expect(toUpdateBody({ ...original, merchant: null }, { ...values, merchant: '' })).toEqual({});
  });

  it('reports whether patchable values changed', () => {
    const values = valuesFromTransaction(original);
    expect(hasChanges(original, values)).toBe(false);
    expect(hasChanges(original, { ...values, description: 'Changed' })).toBe(true);
  });
});
