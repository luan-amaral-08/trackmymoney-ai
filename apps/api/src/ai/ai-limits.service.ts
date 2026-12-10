import { Inject, Injectable } from '@nestjs/common';
import { AI_CONFIG, type AiConfig } from './ai.config.js';
export { AI_CONFIG } from './ai.config.js';
import { AiUsageService } from './ai-usage.service.js';
import {
  AiBusyException,
  AiDisabledException,
  AiGlobalLimitException,
  AiUserLimitException,
} from './ai.errors.js';


export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export function nextUtcMidnight(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
}

@Injectable()
export class AiLimitsService {
  private readonly active = new Map<string, number>();

  constructor(
    private readonly usage: AiUsageService,
    @Inject(AI_CONFIG) private readonly config: AiConfig,
  ) {}

  async assertCanCall(
    userId: string,
    now: Date = new Date(),
  ): Promise<void> {
    if (!this.config.enabled) throw new AiDisabledException();

    const userCount = await this.usage.countToday(userId, now);
    if (userCount >= this.config.userDailyLimit) {
      throw new AiUserLimitException(nextUtcMidnight(now));
    }

    const globalCount = await this.usage.countToday(undefined, now);
    if (globalCount >= this.config.globalDailyLimit) {
      throw new AiGlobalLimitException(nextUtcMidnight(now));
    }
  }

  async getUserUsage(userId: string, now = new Date()) {
    const usedToday = await this.usage.countToday(userId, now);
    return {
      enabled: this.config.enabled,
      dailyLimit: this.config.userDailyLimit,
      usedToday,
      remainingToday: Math.max(
        0,
        this.config.userDailyLimit - usedToday,
      ),
      resetsAt: nextUtcMidnight(now).toISOString(),
    };
  }

  acquire(userId: string): void {
    const active = this.active.get(userId) ?? 0;
    if (active >= this.config.maxConcurrentPerUser) {
      throw new AiBusyException();
    }
    this.active.set(userId, active + 1);
  }

  release(userId: string): void {
    const active = this.active.get(userId) ?? 0;
    if (active <= 1) this.active.delete(userId);
    else this.active.set(userId, active - 1);
  }
}
