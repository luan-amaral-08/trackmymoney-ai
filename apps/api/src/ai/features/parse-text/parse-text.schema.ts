import { z } from 'zod';

export const parseTextSchema = z.object({
  amount: z.string().nullable(),
  type: z.enum(['EXPENSE', 'INCOME']),
  description: z.string().min(1).max(200),
  merchant: z.string().nullable().refine((value) => value === null || value.length <= 80),
  date: z.string().nullable(),
  categoryName: z.string().nullable(),
  accountName: z.string().nullable(),
});

export type ParseTextOutput = z.infer<typeof parseTextSchema>;
export const PARSE_TEXT_SCHEMA_NAME = 'parse_text';
