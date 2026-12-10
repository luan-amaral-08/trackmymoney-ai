import { Injectable, Logger } from '@nestjs/common';
import type { AiFeature, AiStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export interface AiUsageRecord {
  userId: string;
  feature: AiFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  status: AiStatus;
  latencyMs: number;
}

@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(record: AiUsageRecord): Promise<void> {
    try {
      await this.prisma.aiUsage.create({ data: record });
    } catch (error) {
      this.logger.error(
        `Failed to record AI usage (${error instanceof Error ? error.constructor.name : 'UnknownError'})`,
      );
    }
  }

  async countToday(
    userId?: string,
    now: Date = new Date(),
  ): Promise<number> {
    return this.prisma.aiUsage.count({
      where: {
        ...(userId ? { userId } : {}),
        createdAt: { gte: startOfUtcDay(now) },
      },
    });
  }
}
