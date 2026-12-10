import { AiUsageService } from './ai-usage.service.js';
import { AiLimitsService, nextUtcMidnight, startOfUtcDay } from './ai-limits.service.js';
import type { AiConfig } from './ai.config.js';
import { AiBusyException, AiDisabledException, AiUserLimitException } from './ai.errors.js';

const config: AiConfig = {
  enabled: true,
  provider: 'fake',
  userDailyLimit: 2,
  globalDailyLimit: 10,
  timeoutMs: 20000,
  maxConcurrentPerUser: 2,
  maxInputChars: 500,
  fakeDelayMs: 0,
};

describe('AI limits', () => {
  it('uses UTC day boundaries', () => {
    expect(startOfUtcDay(new Date('2026-12-31T23:59:59.999Z')).toISOString())
      .toBe('2026-12-31T00:00:00.000Z');
    expect(nextUtcMidnight(new Date('2026-12-31T23:59:59.999Z')).toISOString())
      .toBe('2027-01-01T00:00:00.000Z');
  });

  it('blocks disabled and user limits', async () => {
    const usage = { countToday: vi.fn().mockResolvedValue(0) } as unknown as AiUsageService;
    await expect(new AiLimitsService(usage, { ...config, enabled: false }).assertCanCall('u'))
      .rejects.toBeInstanceOf(AiDisabledException);
    await expect(new AiLimitsService(
      { countToday: vi.fn().mockResolvedValue(2) } as unknown as AiUsageService,
      config,
    ).assertCanCall('u')).rejects.toBeInstanceOf(AiUserLimitException);
  });

  it('limits concurrency and release frees slots', () => {
    const usage = { countToday: vi.fn() } as unknown as AiUsageService;
    const limits = new AiLimitsService(usage, config);
    limits.acquire('u');
    limits.acquire('u');
    expect(() => limits.acquire('u')).toThrow(AiBusyException);
    limits.release('u');
    limits.acquire('u');
  });
});
