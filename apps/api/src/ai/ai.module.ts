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
import { createParseTextFakeResult } from './features/parse-text/parse-text.fake.js';
import { PARSE_TEXT_SCHEMA_NAME } from './features/parse-text/parse-text.schema.js';
import { ParseTextService } from './features/parse-text/parse-text.service.js';
import { AccountModule } from '../account/account.module.js';
import { CategoryModule } from '../category/category.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { AuthModule } from '../auth/auth.module.js';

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
  useFactory: (config: AiConfig): AiProvider => {
    const provider = new FakeAiProvider(config.fakeDelayMs);
    provider.register(PARSE_TEXT_SCHEMA_NAME, (request) =>
      createParseTextFakeResult(request),
    );
    return provider;
  },
};

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AccountModule,
    CategoryModule,
    TransactionModule,
  ],
  controllers: [AiController],
  providers: [
    aiConfigProvider,
    aiProviderProvider,
    FakeAiProvider,
    AiUsageService,
    AiLimitsService,
    AiService,
    ParseTextService,
  ],
  exports: [AiService, AiLimitsService, ParseTextService],
})
export class AiModule {}
