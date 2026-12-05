import { describe, expect, it } from 'vitest';
import { normalizeBaseUrl } from '@/lib/api/base-url';

describe('normalizeBaseUrl', () => {
  it.each([
    [undefined, 'http://localhost:3000'],
    ['', 'http://localhost:3000'],
    ['   ', 'http://localhost:3000'],
    ['/', 'http://localhost:3000'],
    [' https://api.example.com/// ', 'https://api.example.com'],
  ])('normalizes %s to %s', (value, expected) => {
    expect(normalizeBaseUrl(value)).toBe(expected);
  });
});
