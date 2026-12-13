import type { AiGenerationRequest } from '../../ai-provider.js';
import {
  parsePromptAccounts,
  parsePromptCategories,
  parsePromptToday,
  type PromptCategory,
} from './parse-text.prompt.js';

function addUtcDays(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function capitalise(value: string): string {
  const trimmed = value.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase() : trimmed;
}

function findCategory(categories: PromptCategory[], type: 'EXPENSE' | 'INCOME', text: string): string | null {
  const available = categories.filter((category) => category.type === type);
  const lower = text.toLowerCase();
  const groups: Array<{ keywords: string[]; names: string[] }> = [
    { keywords: ['coffee', 'restaurant', 'lunch', 'dinner'], names: ['dining', 'food', 'restaurant', 'meal', 'coffee'] },
    { keywords: ['uber', 'taxi', 'bus', 'train', 'fuel'], names: ['transport', 'travel', 'fuel', 'taxi', 'transportation'] },
    { keywords: ['supermarket', 'groceries'], names: ['groceries', 'grocery', 'supermarket', 'food'] },
    { keywords: ['salary'], names: ['salary', 'income', 'pay'] },
  ];
  for (const group of groups) {
    if (group.keywords.some((keyword) => lower.includes(keyword))) {
      const match = available.find((category) =>
        group.names.some((name) =>
          category.name.toLowerCase().includes(name),
        ),
      );
      if (match) return match.name;
    }
  }
  return null;
}

export function createParseTextFakeResult(request: AiGenerationRequest): unknown {
  const system = request.system;
  const textPart = request.input.find((part) => part.type === 'text');
  const text = textPart?.type === 'text'
    ? textPart.text.replace(/^<transaction_text>|<\/transaction_text>$/g, '')
    : '';
  const today = parsePromptToday(system) ?? new Date().toISOString().slice(0, 10);
  const categories = parsePromptCategories(system);
  const accounts = parsePromptAccounts(system);
  void accounts;

  const amountMatch = /(?:^|[\s])(?:([0-9]+(?:[.,][0-9]{1,2})?)|([.,][0-9]{1,2}))(?:$|[\s])/u.exec(text);
  const amount = amountMatch?.[1] ?? amountMatch?.[2] ?? null;
  const lower = text.toLowerCase();
  const type = /salary|received|refund|got paid|gift received/.test(lower) ? 'INCOME' : 'EXPENSE';

  let date: string | null = null;
  if (/\byesterday\b/i.test(text)) date = addUtcDays(today, -1);
  else if (/\btoday\b/i.test(text)) date = today;
  else {
    const explicit = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
    if (explicit) date = explicit[1];
  }

  let description = text
    .replace(/(?:[.,][0-9]{1,2}|[0-9]+(?:[.,][0-9]{1,2})?)/g, '')
    .replace(/\b(today|yesterday|last Friday)\b/gi, '')
    .replace(/\b(?:EUR|EURs|USD|GBP|[$€£])\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  description = capitalise(description);

  const merchantMatch = /\s+at\s+([^\s,;.]+)/i.exec(text);
  const merchant = merchantMatch ? capitalise(merchantMatch[1]) : null;
  const categoryName = findCategory(categories, type, text);

  return {
    amount,
    type,
    description: description || 'Transaction',
    merchant,
    date,
    categoryName,
    accountName: null,
  };
}
