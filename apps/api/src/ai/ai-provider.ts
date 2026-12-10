import type { AiFeature } from '../generated/prisma/enums.js';

export type AiInputPart =
  | { type: 'text'; text: string }
  | {
      type: 'image';
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      data: Uint8Array;
    };

export interface AiGenerationRequest {
  feature: AiFeature;
  system: string;
  input: AiInputPart[];
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  maxOutputTokens: number;
  signal: AbortSignal;
}

export interface AiGenerationResult {
  json: unknown;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
}

export interface AiProvider {
  readonly name: string;
  generate(request: AiGenerationRequest): Promise<AiGenerationResult>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
