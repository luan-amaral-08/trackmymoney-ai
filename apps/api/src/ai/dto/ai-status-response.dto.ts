export class AiStatusResponseDto {
  /** Whether AI features are enabled. */
  enabled!: boolean;

  /** Maximum AI calls allowed for the user in one UTC day. */
  dailyLimit!: number;

  /** Number of AI calls used by the user today. */
  usedToday!: number;

  /** Remaining AI calls for the user today. */
  remainingToday!: number;

  /** UTC date-time at which today's usage resets. */
  resetsAt!: string;
}
