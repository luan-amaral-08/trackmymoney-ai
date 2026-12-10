import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AiLimitsService } from './ai-limits.service.js';
import { AiStatusResponseDto } from './dto/ai-status-response.dto.js';

@Controller('ai')
@ApiTags('ai')
@ApiBearerAuth()
export class AiController {
  constructor(private readonly limits: AiLimitsService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get AI status and daily usage' })
  @ApiOkResponse({ type: AiStatusResponseDto })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid or expired access token.',
  })
  async status(@CurrentUser() user: AuthUser): Promise<AiStatusResponseDto> {
    return this.limits.getUserUsage(user.id);
  }
}
