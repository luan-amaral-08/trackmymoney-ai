import { ApiProperty } from '@nestjs/swagger';
import { TransactionType } from '../../generated/prisma/enums.js';
import { TransactionResponseDto } from '../../transaction/dto/transaction-response.dto.js';

export class ProposalDto {
  @ApiProperty({ type: String, nullable: true })
  amountCents!: number | null;

  @ApiProperty({ enum: TransactionType, enumName: 'TransactionType' })
  type!: TransactionType;

  description!: string;

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null;

  @ApiProperty({ type: String, nullable: true })
  date!: string | null;

  @ApiProperty({ type: String, nullable: true })
  categoryId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  accountId!: string | null;
}

export class ParseTextResponseDto {
  proposalToken!: string;
  expiresAt!: string;
  proposal!: ProposalDto;
  warnings!: string[];
  remainingToday!: number;
}

export class ConfirmAiTransactionDto {
  proposalToken!: string;
}
