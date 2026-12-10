import { Logger, Module, type Provider } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AI_PROVIDER, type AiProvider } from './ai-provider.js';
import { AiLimitsService } from './ai-limits.service.js';
import { AI_CONFIG } from './ai.config.js';
import { AiUsageService } from './ai-usage.service.js';
import { AiService } from './ai.service.js';
import { AiController } from './ai.controller.js';
import { loadAiConfig, type AiConfig } from './ai.config.js';
import { FakeAiProvider } from './providers/fake-ai-provider.js';

const aiConfigProvider: Provider = {
  provide: AI_CONFIG,
  useFactory: () => {
    const config = loadAiConfig(process.env);
    if (config.enabled && process.env.NODE_ENV === 'production' && config.provider === 'fake') {
      new Logger('AiModule').warn(
        'AI is enabled in production with the fake provider.',
      );
    }
    return config;
  },
};

const aiProviderProvider: Provider = {
  provide: AI_PROVIDER,
  inject: [AI_CONFIG],
  useFactory: (config: AiConfig): AiProvider =>
    new FakeAiProvider(config.fakeDelayMs),
};

@Module({
  imports: [PrismaModule],
  controllers: [AiController],
  providers: [
    aiConfigProvider,
    aiProviderProvider,
    FakeAiProvider,
    AiUsageService,
    AiLimitsService,
    AiService,
  ],
  exports: [AiService, AiLimitsService],
})
export class AiModule {}
