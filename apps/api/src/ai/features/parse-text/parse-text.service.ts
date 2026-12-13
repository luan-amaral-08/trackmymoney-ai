import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AccountService } from '../../../account/account.service.js';
import { CategoryService } from '../../../category/category.service.js';
import { parseAmount } from '../../../common/amount.js';
import { TransactionSource, TransactionType } from '../../../generated/prisma/enums.js';
import { TransactionService } from '../../../transaction/transaction.service.js';
import type { ConfirmAiTransactionDto } from '../../dto/confirm-ai-transaction.dto.js';
import type { ParseTextDto } from '../../dto/parse-text.dto.js';
import type { ProposalDto } from '../../dto/parse-text-response.dto.js';
import { AI_CONFIG, type AiConfig } from '../../ai.config.js';
import { AiLimitsService } from '../../ai-limits.service.js';
import { AiService } from '../../ai.service.js';
import { buildSystemPrompt } from './parse-text.prompt.js';
import { PARSE_TEXT_SCHEMA_NAME, parseTextSchema, type ParseTextOutput } from './parse-text.schema.js';

type CategoryRow = { id: string; name: string; type: TransactionType; archivedAt: Date | null };
type AccountRow = { id: string; name: string; isDefault: boolean };

function utcDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function isRealCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && utcDay(date) === value;
}

function neutraliseText(value: string): string {
  return value
    .replace(/<\/transaction_text/gi, '[/transaction_text')
    .replace(/<transaction_text/gi, '[transaction_text');
}

@Injectable()
export class ParseTextService {
  constructor(
    private readonly ai: AiService,
    private readonly categories: CategoryService,
    private readonly accounts: AccountService,
    private readonly limits: AiLimitsService,
    private readonly jwt: JwtService,
    private readonly transactions: TransactionService,
    @Inject(AI_CONFIG) private readonly config: AiConfig,
  ) {}

  async parse(userId: string, dto: ParseTextDto) {
    const text = dto.text.trim();
    if (text.length < 2 || text.length > this.config.maxInputChars) {
      throw new BadRequestException(
        `Text must be between 2 and ${this.config.maxInputChars} characters.`,
      );
    }
    if (!isRealCalendarDay(dto.today)) {
      throw new BadRequestException('today must be a real calendar day in YYYY-MM-DD format');
    }

    const todayDate = new Date(`${dto.today}T00:00:00.000Z`);
    const serverToday = new Date();
    const serverDay = new Date(Date.UTC(serverToday.getUTCFullYear(), serverToday.getUTCMonth(), serverToday.getUTCDate()));
    const difference = Math.round((todayDate.getTime() - serverDay.getTime()) / 86_400_000);
    if (Math.abs(difference) > 2) {
      throw new BadRequestException('today must be within 2 days of the server UTC date');
    }

    const [categoryRows, accountRows] = await Promise.all([
      this.categories.findAll(userId, { includeArchived: false }),
      this.accounts.findByUserId(userId),
    ]);

    const promptCategories = categoryRows.map((category) => ({
      name: category.name,
      type: category.type,
    }));
    const system = buildSystemPrompt({
      today: dto.today,
      categories: promptCategories,
      accounts: accountRows.map((account) => account.name),
    });
    const input = `<transaction_text>${neutraliseText(text)}</transaction_text>`;

    const model = await this.ai.generateStructured<ParseTextOutput>(userId, {
      feature: 'PARSE_TEXT',
      system,
      input: [{ type: 'text', text: input }],
      schema: parseTextSchema,
      schemaName: PARSE_TEXT_SCHEMA_NAME,
      maxOutputTokens: 300,
    });

    const warnings: string[] = [];
    let amountCents: number | null = null;
    if (model.amount !== null) {
      const parsed = parseAmount(model.amount);
      if (parsed.ok) amountCents = parsed.cents;
      else warnings.push("Couldn't read an amount: please enter it.");
    } else {
      warnings.push("Couldn't read an amount: please enter it.");
    }

    let proposedType: TransactionType =
      model.type === 'INCOME' ? TransactionType.INCOME : TransactionType.EXPENSE;
    let categoryId: string | null = null;
    if (model.categoryName) {
      const matched = (categoryRows as CategoryRow[]).find(
        (category) =>
          category.archivedAt === null &&
          category.type === proposedType &&
          category.name.toLocaleLowerCase() === model.categoryName?.toLocaleLowerCase(),
      );
      if (matched) categoryId = matched.id;
      else warnings.push('Pick a category.');
    } else {
      warnings.push('Pick a category.');
    }

    const accountMatch = model.accountName
      ? (accountRows as AccountRow[]).find(
          (account) => account.name.toLocaleLowerCase() === model.accountName?.toLocaleLowerCase(),
        )
      : undefined;
    let accountId: string | null = null;
    if (accountMatch) accountId = accountMatch.id;
    else {
      const defaultAccount = (accountRows as AccountRow[]).find((account) => account.isDefault);
      const onlyAccount = accountRows.length === 1 ? accountRows[0] : undefined;
      accountId = defaultAccount?.id ?? onlyAccount?.id ?? null;
    }

    let date: string | null = null;
    if (model.date && isRealCalendarDay(model.date)) {
      const dateValue = new Date(`${model.date}T00:00:00.000Z`);
      const oldest = new Date(todayDate);
      oldest.setUTCDate(oldest.getUTCDate() - 366);
      const latest = new Date(todayDate);
      latest.setUTCDate(latest.getUTCDate() + 7);
      if (dateValue >= oldest && dateValue <= latest) date = model.date;
    }
    if (!date) {
      warnings.push("Couldn't determine the date, so today's date is suggested.");
      date = dto.today;
    }

    const description = model.description.trim() || 'Transaction';
    const merchant = model.merchant?.trim() || null;
    const proposal: ProposalDto & { type: TransactionType } = {
      amountCents,
      type: proposedType,
      description,
      merchant,
      date,
      categoryId,
      accountId,
    };

    const expiresInSeconds = 15 * 60;
    const proposalToken = await this.jwt.signAsync(
      { sub: userId, typ: 'ai-proposal', src: 'AI_TEXT' },
      { secret: this.config.proposalSecret, expiresIn: expiresInSeconds },
    );
    const usage = await this.limits.getUserUsage(userId);
    return {
      proposalToken,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
      proposal,
      warnings,
      remainingToday: usage.remainingToday,
    };
  }

  async confirm(userId: string, dto: ConfirmAiTransactionDto) {
    const invalid = () =>
      new BadRequestException('This AI suggestion expired or is invalid. Please create it again.');
    let payload: { sub?: string; typ?: string; src?: string };
    try {
      payload = await this.jwt.verifyAsync<{
        sub?: string;
        typ?: string;
        src?: string;
      }>(dto.proposalToken, { secret: this.config.proposalSecret });
    } catch {
      throw invalid();
    }
    if (
      payload.typ !== 'ai-proposal' ||
      payload.sub !== userId ||
      payload.src !== 'AI_TEXT'
    ) {
      throw invalid();
    }
    const { proposalToken, ...createDto } = dto;
    void proposalToken;
    return this.transactions.create(userId, createDto, TransactionSource.AI_TEXT);
  }
}
