import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import type { AiFeature } from '../generated/prisma/enums.js';
import { AiStatus as AiStatusValues } from '../generated/prisma/enums.js';
import type { AiConfig } from './ai.config.js';
import {
  AI_PROVIDER,
  type AiInputPart,
  type AiProvider,
} from './ai-provider.js';
import {
  AiInvalidOutputException,
  AiUnavailableException,
} from './ai.errors.js';
import { AI_CONFIG } from './ai.config.js';
import { AiLimitsService } from './ai-limits.service.js';
import { AiUsageService } from './ai-usage.service.js';

export interface AiGenerateOptions<T> {
  feature: AiFeature;
  system: string;
  input: AiInputPart[];
  schema: z.ZodType<T>;
  schemaName: string;
  maxOutputTokens: number;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly usage: AiUsageService,
    private readonly limits: AiLimitsService,
    @Inject(AI_CONFIG) private readonly config: AiConfig,
  ) {}

  async generateStructured<T>(
    userId: string,
    options: AiGenerateOptions<T>,
  ): Promise<T> {
    await this.limits.assertCanCall(userId);
    this.limits.acquire(userId);

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort(new DOMException('The operation was aborted.', 'AbortError'));
    }, this.config.timeoutMs);
    const startedAt = Date.now();

    try {
      const jsonSchema = z.toJSONSchema(options.schema);
      let generationPromise = this.provider.generate({
        feature: options.feature,
        system: options.system,
        input: options.input,
        schemaName: options.schemaName,
        jsonSchema,
        maxOutputTokens: options.maxOutputTokens,
        signal: controller.signal,
      });

      if (typeof AbortSignal !== 'undefined') {
        const abortPromise = new Promise<never>((_, reject) => {
          if (controller.signal.aborted) {
            reject(controller.signal.reason);
            return;
          }
          controller.signal.addEventListener(
            'abort',
            () => reject(controller.signal.reason),
            { once: true },
          );
        });
        generationPromise = Promise.race([generationPromise, abortPromise]);
      }

      let result;
      try {
        result = await generationPromise;
      } catch (error) {
        const latency = Date.now() - startedAt;
        await this.usage.record({
          userId,
          feature: options.feature,
          model: this.provider.name,
          inputTokens: 0,
          outputTokens: 0,
          status: AiStatusValues.ERROR,
          latencyMs: latency,
        });
        this.logger.warn(
          `AI provider call failed; feature=${options.feature}; provider=${this.provider.name}; latencyMs=${latency}; error=${error instanceof Error ? error.constructor.name : 'UnknownError'}`,
        );
        throw new AiUnavailableException();
      }

      const parsed = options.schema.safeParse(result.json);
      if (!parsed.success) {
        const latency = Date.now() - startedAt;
        await this.usage.record({
          userId,
          feature: options.feature,
          model: result.model,
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          status: AiStatusValues.INVALID_OUTPUT,
          latencyMs: latency,
        });
        const paths = parsed.error.issues.map((issue) =>
          issue.path.map(String).join('.'),
        );
        this.logger.warn(
          `AI output failed schema validation; paths=${paths.join(',') || 'root'}`,
        );
        throw new AiInvalidOutputException();
      }

      const latency = Date.now() - startedAt;
      await this.usage.record({
        userId,
        feature: options.feature,
        model: result.model,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        status: AiStatusValues.SUCCESS,
        latencyMs: latency,
      });
      return parsed.data;
    } finally {
      clearTimeout(timeout);
      this.limits.release(userId);
    }
  }
}
