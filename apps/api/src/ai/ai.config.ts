import { z } from 'zod';

export type AiProviderName = 'fake';

export interface AiConfig {
  enabled: boolean;
  provider: AiProviderName;
  userDailyLimit: number;
  globalDailyLimit: number;
  timeoutMs: number;
  maxConcurrentPerUser: number;
  maxInputChars: number;
  fakeDelayMs: number;
  proposalSecret: string;
}

export const AI_CONFIG = Symbol('AI_CONFIG');

function integerEnv(
  env: Record<string, string | undefined>,
  name: string,
  defaultValue: number,
  min: number,
  max: number,
): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return defaultValue;

  const result = z
    .string()
    .regex(/^[-+]?\d+$/, `${name} must be an integer`)
    .transform((value) => Number(value))
    .pipe(z.number().int().min(min).max(max))
    .safeParse(raw);

  if (!result.success) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return result.data;
}

export function loadAiConfig(
  env: Record<string, string | undefined>,
): AiConfig {
  const provider = env.AI_PROVIDER?.trim();
  if (provider && provider !== 'fake') {
    throw new Error(`AI_PROVIDER '${provider}' is not supported yet`);
  }

  const enabled = env.AI_ENABLED === 'true';
  const proposalSecret = env.AI_PROPOSAL_SECRET?.trim() ?? '';
  if (enabled && proposalSecret.length < 32) {
    throw new Error('AI_PROPOSAL_SECRET must be at least 32 characters when AI is enabled');
  }

  return {
    enabled,
    provider: 'fake',
    userDailyLimit: integerEnv(env, 'AI_USER_DAILY_LIMIT', 20, 0, 1000),
    globalDailyLimit: integerEnv(env, 'AI_GLOBAL_DAILY_LIMIT', 100, 0, 100000),
    timeoutMs: integerEnv(env, 'AI_TIMEOUT_MS', 20000, 1000, 120000),
    maxConcurrentPerUser: integerEnv(
      env,
      'AI_MAX_CONCURRENT_PER_USER',
      2,
      1,
      5,
    ),
    maxInputChars: integerEnv(env, 'AI_MAX_INPUT_CHARS', 500, 50, 5000),
    fakeDelayMs: integerEnv(env, 'AI_FAKE_DELAY_MS', 0, 0, 10000),
    proposalSecret,
  };
}
