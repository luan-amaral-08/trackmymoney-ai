import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IsCalendarDay } from '../../common/is-calendar-day.decorator.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ParseTextDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  text!: string;

  @IsCalendarDay()
  today!: string;
}
