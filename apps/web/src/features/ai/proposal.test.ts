import { describe, expect, it } from 'vitest';
import { formatCentsForInput, parseAmount } from '@/lib/amount';
import { proposalHints, proposalToFormValues, toConfirmBody } from './proposal';

const account = { id: '123e4567-e89b-42d3-a456-426614174000', name: 'Cash', currency: 'EUR', isDefault: true };

describe('proposal helpers', () => {
  it('maps a full proposal and preserves amount round trips', () => {
    const proposal = {
      type: 'EXPENSE' as const,
      amountCents: 1250,
      description: 'Lunch',
      merchant: 'Cafe',
      date: '2026-01-02',
      categoryId: '123e4567-e89b-42d3-a456-426614174001',
      accountId: account.id,
    };
    const values = proposalToFormValues(proposal, { accounts: [account], today: '2026-01-01' });
    expect(values.amount).toBe('12.50');
    expect(parseAmount(values.amount)).toEqual({ ok: true, cents: 1250 });
    expect(formatCentsForInput(parseAmount(values.amount).ok ? 1250 : 0)).toBe('12.50');
  });

  it('uses fallbacks for null fields and missing accounts', () => {
    const proposal = {
      type: 'INCOME' as const,
      amountCents: null,
      description: 'Salary',
      merchant: null,
      date: null,
      categoryId: null,
      accountId: null,
    };
    const values = proposalToFormValues(proposal, { accounts: [account], today: '2026-01-01' });
    expect(values).toMatchObject({ amount: '', merchant: '', accountId: account.id, categoryId: '', date: '2026-01-01' });
    expect(proposalHints(proposal)).toEqual({ amount: true, category: true });
  });

  it('creates confirm bodies without type or source', () => {
    const values = {
      type: 'EXPENSE' as const,
      amount: '12.50',
      description: 'Lunch',
      merchant: '',
      accountId: account.id,
      categoryId: '123e4567-e89b-42d3-a456-426614174001',
      date: '2026-01-01',
    };
    const body = toConfirmBody(values, 'proposal-token');
    expect(body).toMatchObject({ proposalToken: 'proposal-token', amountCents: 1250 });
    expect(body).not.toHaveProperty('type');
    expect(body).not.toHaveProperty('source');
  });
});
