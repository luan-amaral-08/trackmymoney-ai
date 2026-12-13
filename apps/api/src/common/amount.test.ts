import { describe, expect, it } from 'vitest';
import { formatCentsForInput, parseAmount } from './amount.js';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12,50', 1250],
    ['0.99', 99],
    ['.5', 50],
    [',5', 50],
    ['00.50', 50],
    [' 12 ', 1200],
    ['20000000.00', 2_000_000_000],
  ])('parses %s exactly', (input, cents) => {
    expect(parseAmount(input)).toEqual({ ok: true, cents });
  });

  it.each([
    ['', 'empty'],
    ['  ', 'empty'],
    ['1,234.56', 'format'],
    ['1.234', 'format'],
    ['-1', 'format'],
    ['+1', 'format'],
    ['abc', 'format'],
    ['1e3', 'format'],
    ['€1', 'format'],
    ['12.', 'format'],
    ['12,', 'format'],
    ['1 2', 'format'],
    ['１２', 'format'],
    ['.', 'format'],
    ['0', 'zero'],
    ['0.00', 'zero'],
    ['20000000.01', 'too-large'],
    ['99999999999', 'too-large'],
  ])('rejects %s as %s', (input, reason) => {
    expect(parseAmount(input)).toEqual({ ok: false, reason });
  });

  it('round trips cents from 1 to 10000', () => {
    for (let cents = 1; cents <= 10_000; cents += 1) {
      expect(parseAmount(formatCentsForInput(cents))).toEqual({ ok: true, cents });
    }
  });
});
