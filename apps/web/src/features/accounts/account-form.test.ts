import { describe, expect, it } from 'vitest';
import { accountFormSchema, defaultAccountValues, hasAccountChanges, toCreateAccountBody, toUpdateAccountBody } from './account-form';
import type { components } from '@/lib/api/schema';

type Account = components['schemas']['AccountResponseDto'];

const original: Account = {
  id: 'account-id', userId: 'user-id', name: 'Main', currency: 'EUR', openingBalanceCents: -1250,
  isDefault: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

describe('account form model', () => {
  it('validates trimmed names and signed opening balances', () => {
    expect(accountFormSchema.parse({ name: ' Main ', openingBalance: '-12,50' })).toEqual({
      name: 'Main', openingBalance: '-12,50',
    });
    expect(accountFormSchema.safeParse({ name: ' ', openingBalance: '' }).success).toBe(false);
    expect(accountFormSchema.safeParse({ name: 'Main', openingBalance: '1.234' }).success).toBe(false);
    expect(accountFormSchema.safeParse({ name: 'Main', openingBalance: '20000000.01' }).success).toBe(false);
    expect(accountFormSchema.safeParse({ name: 'Main', openingBalance: '' }).success).toBe(true);
  });

  it('builds create bodies with currency and omits a zero opening balance', () => {
    expect(defaultAccountValues()).toEqual({ name: '', openingBalance: '' });
    expect(toCreateAccountBody({ name: ' New ', openingBalance: '' }, 'EUR')).toEqual({
      name: 'New', currency: 'EUR',
    });
    expect(toCreateAccountBody({ name: 'New', openingBalance: '-1.25' }, 'USD')).toEqual({
      name: 'New', currency: 'USD', openingBalanceCents: -125,
    });
  });

  it('builds updates using only changed fields and compares amounts as cents', () => {
    expect(toUpdateAccountBody(original, { name: ' Main ', openingBalance: '-12.50' })).toEqual({});
    expect(toUpdateAccountBody(original, { name: 'Bills', openingBalance: '0' })).toEqual({
      name: 'Bills', openingBalanceCents: 0,
    });
    expect(hasAccountChanges(original, { name: 'Main', openingBalance: '-12,50' })).toBe(false);
    expect(hasAccountChanges(original, { name: 'Other', openingBalance: '-12.50' })).toBe(true);
    expect(hasAccountChanges(original, { name: 'Main', openingBalance: 'bad' })).toBe(false);
  });
});
