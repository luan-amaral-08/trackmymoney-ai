import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createParseTextFakeResult } from './parse-text.fake.js';
import { buildSystemPrompt } from './parse-text.prompt.js';

function run(text: string) {
  const system = buildSystemPrompt({
    today: '2026-10-30',
    categories: [
      { name: 'Dining', type: 'EXPENSE' },
      { name: 'Transport', type: 'EXPENSE' },
      { name: 'Salary', type: 'INCOME' },
    ],
    accounts: ['Checking'],
  });
  return createParseTextFakeResult({
    feature: 'PARSE_TEXT',
    system,
    input: [{ type: 'text', text: `<transaction_text>${text}</transaction_text>` }],
    schemaName: 'parse_text',
    jsonSchema: z.toJSONSchema(z.object({})),
    maxOutputTokens: 300,
    signal: new AbortController().signal,
  });
}

describe('parse text fake', () => {
  it('parses expense text', () => {
    expect(run('coffee 2.50 yesterday')).toMatchObject({
      amount: '2.50',
      type: 'EXPENSE',
      date: '2026-10-29',
      categoryName: 'Dining',
      accountName: null,
    });
  });

  it('parses income text', () => {
    expect(run('salary 1500 today')).toMatchObject({
      amount: '1500',
      type: 'INCOME',
      date: '2026-10-30',
      categoryName: 'Salary',
    });
  });

  it('parses comma amounts and no amount', () => {
    expect(run('12,5')).toMatchObject({ amount: '12,5', type: 'EXPENSE' });
    expect(run('coffee')).toMatchObject({ amount: null });
  });
});
