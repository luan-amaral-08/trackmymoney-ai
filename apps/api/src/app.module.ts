import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { AccountModule } from './account/account.module.js';
import { CategoryModule } from './category/category.module.js';
import { TransactionModule } from './transaction/transaction.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { AiModule } from './ai/ai.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60 * 1000, limit: 60 }]),
    PrismaModule,
    UsersModule,
    AuthModule,
    AccountModule,
    CategoryModule,
    TransactionModule,
    DashboardModule,
    AiModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Order matters: rate limiting runs first, then authentication.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}