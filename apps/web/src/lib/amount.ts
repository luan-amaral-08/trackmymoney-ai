export type AmountError = 'empty' | 'format' | 'zero' | 'too-large';

export function parseAmount(input: string):
  | { ok: true; cents: number }
  | { ok: false; reason: AmountError } {
  const value = input.trim();
  if (!value) return { ok: false, reason: 'empty' };

  const match = /^(?:([0-9]+)(?:[.,]([0-9]{1,2}))?|[.,]([0-9]{1,2}))$/.exec(value);
  if (!match) return { ok: false, reason: 'format' };

  const integer = match[1] ?? '0';
  if (integer.length > 10) return { ok: false, reason: 'too-large' };

  const cents = Number(integer + (match[2] ?? match[3] ?? '').padEnd(2, '0'));
  if (cents > 2_000_000_000) return { ok: false, reason: 'too-large' };
  if (cents === 0) return { ok: false, reason: 'zero' };
  return { ok: true, cents };
}

export function formatCentsForInput(cents: number): string {
  return `${Math.trunc(cents / 100)}.${(cents % 100).toString().padStart(2, '0')}`;
}

export function amountErrorMessage(reason: AmountError): string {
  switch (reason) {
    case 'empty': return 'Enter an amount.';
    case 'format': return 'Enter a valid amount with up to two decimal places.';
    case 'zero': return 'Amount must be greater than zero.';
    case 'too-large': return 'Amount must not exceed 20,000,000.00.';
  }
}
