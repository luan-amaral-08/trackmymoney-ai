import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AiLimitsService } from './ai-limits.service.js';
import { AiStatusResponseDto } from './dto/ai-status-response.dto.js';
import { ParseTextDto } from './dto/parse-text.dto.js';
import { ParseTextResponseDto } from './dto/parse-text-response.dto.js';
import { ConfirmAiTransactionDto } from './dto/confirm-ai-transaction.dto.js';
import { TransactionResponseDto } from '../transaction/dto/transaction-response.dto.js';
import { ParseTextService } from './features/parse-text/parse-text.service.js';

@Controller('ai')
@ApiTags('ai')
@ApiBearerAuth()
export class AiController {
  constructor(
    private readonly limits: AiLimitsService,
    private readonly parseText?: ParseTextService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Get AI status and daily usage' })
  @ApiOkResponse({ type: AiStatusResponseDto })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid or expired access token.',
  })
  async status(@CurrentUser() user: AuthUser): Promise<AiStatusResponseDto> {
    return this.limits.getUserUsage(user.id);
  }

  @Post('transactions/parse-text')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @ApiOperation({ summary: 'Parse text into a transaction proposal' })
  @ApiOkResponse({ type: ParseTextResponseDto })
  @ApiBadRequestResponse({ description: 'Text or today is invalid.' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired access token.' })
  @ApiNotFoundResponse({ description: 'An account or category was not found.' })
  @ApiTooManyRequestsResponse({ description: 'AI_USER_LIMIT, AI_GLOBAL_LIMIT or AI_BUSY.' })
  @ApiBadGatewayResponse({ description: 'AI_UNAVAILABLE or AI_INVALID_OUTPUT.' })
  @ApiServiceUnavailableResponse({ description: 'AI_DISABLED.' })
  parse(@CurrentUser() user: AuthUser, @Body() dto: ParseTextDto) {
    return this.parseText!.parse(user.id, dto);
  }

  @Post('transactions/confirm')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @ApiOperation({ summary: 'Confirm an AI transaction proposal' })
  @ApiCreatedResponse({ type: TransactionResponseDto })
  @ApiBadRequestResponse({ description: 'The proposal token or transaction details are invalid.' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired access token.' })
  @ApiNotFoundResponse({ description: 'The account or category was not found.' })
  @ApiTooManyRequestsResponse({ description: 'Throttled by the route limit.' })
  @ApiBadGatewayResponse({ description: 'No AI provider is called for confirmation.' })
  @ApiServiceUnavailableResponse({ description: 'No AI provider is called for confirmation.' })
  confirm(@CurrentUser() user: AuthUser, @Body() dto: ConfirmAiTransactionDto) {
    return this.parseText!.confirm(user.id, dto);
  }
}
