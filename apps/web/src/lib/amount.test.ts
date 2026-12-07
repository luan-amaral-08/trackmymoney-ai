import { describe, expect, it } from 'vitest';
import { formatCentsForInput, parseAmount, parseSignedAmount } from './amount';

describe('parseAmount', () => {
  it.each([
    ['12', 1200], ['12.5', 1250], ['12,50', 1250], ['0.99', 99],
    ['.5', 50], [',5', 50], ['00.50', 50], [' 12 ', 1200],
    ['20000000.00', 2000000000], ['1.15', 115], ['0.07', 7],
  ])('parses %s exactly', (input, cents) => {
    expect(parseAmount(input as string)).toEqual({ ok: true, cents });
  });

  describe('parseSignedAmount', () => {
    it.each([
      ['-12,50', -1250], ['12', 1200], ['0', 0], ['-0', 0], ['0.00', 0],
      ['20000000.00', 2000000000], ['-20000000.00', -2000000000],
    ])('parses %s exactly', (input, cents) => {
      const result = parseSignedAmount(input);
      expect(result).toEqual({ ok: true, cents });
      if (input === '-0') expect(Object.is(result.ok && result.cents, -0)).toBe(false);
    });

    it.each([
      '-', '--5', '+5', '1,234', '12.345', '1e3', '', ' ',
    ])('rejects %s as a format error', (input) => {
      expect(parseSignedAmount(input)).toEqual({ ok: false, reason: 'format' });
    });

    it.each(['20000000.01', '-20000000.01', '99999999999'])('rejects %s as too large', (input) => {
      expect(parseSignedAmount(input)).toEqual({ ok: false, reason: 'too-large' });
    });

    it('round trips every cent from -10000 to 10000', () => {
      for (let cents = -10000; cents <= 10000; cents += 1) {
        expect(parseSignedAmount(formatCentsForInput(cents))).toEqual({ ok: true, cents });
      }
    });
  });

  it.each([
    ['', 'empty'], ['  ', 'empty'], ['1,234.56', 'format'], ['1.234', 'format'],
    ['-1', 'format'], ['+1', 'format'], ['abc', 'format'], ['1e3', 'format'],
    ['€1', 'format'], ['12.', 'format'], ['12,', 'format'], ['1 2', 'format'],
    ['１２', 'format'], ['.', 'format'], ['0', 'zero'], ['0.00', 'zero'],
    ['20000000.01', 'too-large'], ['99999999999', 'too-large'],
  ])('rejects %s as %s', (input, reason) => {
    expect(parseAmount(input)).toEqual({ ok: false, reason });
  });

  it('round trips every cent from 1 to 10000', () => {
    for (let cents = 1; cents <= 10000; cents += 1) {
      expect(parseAmount(formatCentsForInput(cents))).toEqual({ ok: true, cents });
    }
  });
});
