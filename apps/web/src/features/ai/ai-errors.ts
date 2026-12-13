import { ApiError } from '@/lib/api/unwrap';

export type AiErrorDescription = {
  message: string;
  offerManual: boolean;
};

export function formatAiResetTime(resetsAt?: string): string {
  if (!resetsAt) return 'tomorrow';
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return 'tomorrow';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function describeAiError(error: unknown): AiErrorDescription {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'AI_USER_LIMIT':
        return {
          message: `You've reached today's AI limit. It resets at ${formatAiResetTime(error.resetsAt)}.`,
          offerManual: true,
        };
      case 'AI_GLOBAL_LIMIT':
        return {
          message: 'The daily AI budget for this app has been used up. Please try again tomorrow, or add the transaction manually.',
          offerManual: true,
        };
      case 'AI_BUSY':
        return { message: 'Another suggestion is still running. Please wait a moment.', offerManual: false };
      case 'AI_DISABLED':
        return { message: 'AI suggestions are turned off right now.', offerManual: true };
      case 'AI_UNAVAILABLE':
      case 'AI_INVALID_OUTPUT':
        return { message: error.message, offerManual: true };
    }

    if (error.status === 400) {
      return { message: error.message, offerManual: true };
    }
    if (error.status === 429) {
      return { message: 'Too many requests. Please wait a moment.', offerManual: false };
    }
  }

  if (
    error instanceof TypeError ||
    (
      typeof error === 'object' &&
      error !== null &&
      (!('status' in error) || typeof (error as { status?: unknown }).status !== 'number')
    )
  ) {
    return {
      message: "We couldn't reach the server. Check your connection and try again.",
      offerManual: true,
    };
  }
  return { message: 'Something went wrong. Please try again.', offerManual: true };
}
