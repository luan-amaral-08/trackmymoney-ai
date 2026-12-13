import { loadAiConfig } from './ai.config.js';

describe('loadAiConfig', () => {
  it('loads defaults', () => {
    expect(loadAiConfig({})).toEqual({
      enabled: false,
      provider: 'fake',
      userDailyLimit: 20,
      globalDailyLimit: 100,
      timeoutMs: 20000,
      maxConcurrentPerUser: 2,
      maxInputChars: 500,
      fakeDelayMs: 0,
      proposalSecret: '',
    });
  });

  it('accepts exact true and valid boundaries', () => {
    expect(loadAiConfig({
      AI_ENABLED: 'true',
      AI_PROPOSAL_SECRET: 'proposal-secret-with-at-least-32-chars',
    }).enabled).toBe(true);
    expect(loadAiConfig({ AI_ENABLED: 'TRUE' }).enabled).toBe(false);
    expect(loadAiConfig({
      AI_USER_DAILY_LIMIT: '1000',
      AI_GLOBAL_DAILY_LIMIT: '100000',
      AI_TIMEOUT_MS: '120000',
      AI_MAX_CONCURRENT_PER_USER: '5',
      AI_MAX_INPUT_CHARS: '5000',
      AI_FAKE_DELAY_MS: '10000',
    })).toMatchObject({
      userDailyLimit: 1000,
      globalDailyLimit: 100000,
      timeoutMs: 120000,
      maxConcurrentPerUser: 5,
      maxInputChars: 5000,
      fakeDelayMs: 10000,
    });
  });

  it.each([
    ['AI_USER_DAILY_LIMIT', '-1'],
    ['AI_USER_DAILY_LIMIT', '1001'],
    ['AI_USER_DAILY_LIMIT', '1.5'],
    ['AI_TIMEOUT_MS', '999'],
    ['AI_FAKE_DELAY_MS', '10001'],
  ])('rejects invalid %s values', (name, value) => {
    expect(() => loadAiConfig({ [name]: value })).toThrow(name);
  });

  it('treats empty numeric values as unset', () => {
    expect(loadAiConfig({ AI_USER_DAILY_LIMIT: '' }).userDailyLimit).toBe(20);
  });

  it('rejects unsupported providers', () => {
    expect(() => loadAiConfig({ AI_PROVIDER: 'openai' })).toThrow(
      "AI_PROVIDER 'openai' is not supported yet",
    );
  });
});
