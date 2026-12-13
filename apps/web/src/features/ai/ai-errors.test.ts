import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/unwrap';
import { describeAiError } from './ai-errors';

describe('describeAiError', () => {
  it.each([
    ['AI_USER_LIMIT', 429, "You've reached today's AI limit.", true],
    ['AI_GLOBAL_LIMIT', 429, 'The daily AI budget', true],
    ['AI_BUSY', 429, 'Another suggestion', false],
    ['AI_DISABLED', 503, 'AI suggestions are turned off', true],
    ['AI_UNAVAILABLE', 502, 'Provider unavailable', true],
    ['AI_INVALID_OUTPUT', 502, 'Invalid output', true],
  ])('maps %s', (code, status, text, offerManual) => {
    const result = describeAiError(new ApiError(status as number, text as string, { code: code as string }));
    expect(result.offerManual).toBe(offerManual);
    expect(result.message).toContain(text);
    expect(result.message).not.toContain('[object Object]');
  });

  it('maps status 400 and plain 429', () => {
    expect(describeAiError(new ApiError(400, 'Bad text')).message).toBe('Bad text');
    expect(describeAiError(new ApiError(429, 'limited')).message).toBe('Too many requests. Please wait a moment.');
  });

  it('maps network and unknown errors without raw text', () => {
    expect(describeAiError(new TypeError('secret network text')).message).not.toContain('secret');
    expect(describeAiError({ unexpected: true }).offerManual).toBe(true);
  });

  it('uses a reset time or tomorrow fallback', () => {
    const reset = describeAiError(new ApiError(429, 'Limit', {
      code: 'AI_USER_LIMIT',
      resetsAt: '2026-01-02T10:30:00Z',
    }));
    expect(reset.message).not.toContain('tomorrow');
    const missing = describeAiError(new ApiError(429, 'Limit', { code: 'AI_USER_LIMIT' }));
    expect(missing.message).toContain('tomorrow');
  });
});
