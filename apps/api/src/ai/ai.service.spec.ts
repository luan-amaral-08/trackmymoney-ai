import { z } from 'zod';
import type { AiProvider } from './ai-provider.js';
import { AiService } from './ai.service.js';
import type { AiUsageService } from './ai-usage.service.js';
import type { AiLimitsService } from './ai-limits.service.js';
import type { AiConfig } from './ai.config.js';
import { AiInvalidOutputException, AiUnavailableException } from './ai.errors.js';

const config: AiConfig = {
  enabled: true,
  provider: 'fake',
  userDailyLimit: 20,
  globalDailyLimit: 100,
  timeoutMs: 1000,
  maxConcurrentPerUser: 2,
  maxInputChars: 500,
  fakeDelayMs: 0,
  proposalSecret: 'test-proposal-secret-that-is-at-least-32',
};

describe('AiService', () => {
  function setup(provider: AiProvider) {
    const usage = { record: vi.fn().mockResolvedValue(undefined) };
    const limits = {
      assertCanCall: vi.fn().mockResolvedValue(undefined),
      acquire: vi.fn(),
      release: vi.fn(),
    };
    const service = new AiService(
      provider,
      usage as unknown as AiUsageService,
      limits as unknown as AiLimitsService,
      config,
    );
    return { service, usage, limits };
  }

  it('returns parsed data and records SUCCESS', async () => {
    const provider = {
      name: 'fake',
      generate: vi.fn().mockResolvedValue({
        json: { value: 'ok' },
        usage: { inputTokens: 2, outputTokens: 3 },
        model: 'fake',
      }),
    } satisfies AiProvider;
    const { service, usage, limits } = setup(provider);

    await expect(service.generateStructured('u', {
      feature: 'ASK',
      system: 'system',
      input: [{ type: 'text', text: 'hello' }],
      schema: z.object({ value: z.string() }),
      schemaName: 'answer',
      maxOutputTokens: 100,
    })).resolves.toEqual({ value: 'ok' });
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'SUCCESS' }));
    expect(limits.release).toHaveBeenCalledWith('u');
  });

  it('records INVALID_OUTPUT and throws a stable exception', async () => {
    const provider = {
      name: 'fake',
      generate: vi.fn().mockResolvedValue({
        json: { wrong: true },
        usage: { inputTokens: 2, outputTokens: 3 },
        model: 'fake',
      }),
    } satisfies AiProvider;
    const { service, usage } = setup(provider);

    await expect(service.generateStructured('u', {
      feature: 'ASK',
      system: 'system',
      input: [],
      schema: z.object({ value: z.string() }),
      schemaName: 'answer',
      maxOutputTokens: 100,
    })).rejects.toBeInstanceOf(AiInvalidOutputException);
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'INVALID_OUTPUT' }));
  });

  it('records ERROR and hides provider error text', async () => {
    const provider = {
      name: 'fake',
      generate: vi.fn().mockRejectedValue(new Error('secret provider details')),
    } satisfies AiProvider;
    const { service, usage } = setup(provider);

    await expect(service.generateStructured('u', {
      feature: 'ASK',
      system: 'system',
      input: [],
      schema: z.object({ value: z.string() }),
      schemaName: 'answer',
      maxOutputTokens: 100,
    })).rejects.toBeInstanceOf(AiUnavailableException);
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'ERROR' }));
  });
});
