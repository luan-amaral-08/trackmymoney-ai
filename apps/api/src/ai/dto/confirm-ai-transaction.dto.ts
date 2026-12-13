import { IsString, Length } from 'class-validator';
import { CreateTransactionDto } from '../../transaction/dto/create-transaction.dto.js';

export class ConfirmAiTransactionDto extends CreateTransactionDto {
  @IsString()
  @Length(20, 2000)
  proposalToken!: string;
}
