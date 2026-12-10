import { HttpException, HttpStatus } from '@nestjs/common';

function exceptionBody(
  statusCode: number,
  error: string,
  message: string,
  code: string,
  resetsAt?: string,
) {
  return {
    statusCode,
    error,
    message,
    code,
    ...(resetsAt ? { resetsAt } : {}),
  };
}

export class AiDisabledException extends HttpException {
  constructor() {
    super(
      exceptionBody(
        HttpStatus.SERVICE_UNAVAILABLE,
        'Service Unavailable',
        'AI features are turned off right now.',
        'AI_DISABLED',
      ),
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}

export class AiUserLimitException extends HttpException {
  constructor(resetsAt: Date) {
    super(
      exceptionBody(
        HttpStatus.TOO_MANY_REQUESTS,
        'Too Many Requests',
        "You've reached today's AI limit. It resets at the start of the next UTC day.",
        'AI_USER_LIMIT',
        resetsAt.toISOString(),
      ),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export class AiGlobalLimitException extends HttpException {
  constructor(resetsAt: Date) {
    super(
      exceptionBody(
        HttpStatus.TOO_MANY_REQUESTS,
        'Too Many Requests',
        'The daily AI budget for this app has been used up. Please try again tomorrow, or enter the transaction manually.',
        'AI_GLOBAL_LIMIT',
        resetsAt.toISOString(),
      ),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export class AiBusyException extends HttpException {
  constructor() {
    super(
      exceptionBody(
        HttpStatus.TOO_MANY_REQUESTS,
        'Too Many Requests',
        'Another AI request is still running. Please wait a moment.',
        'AI_BUSY',
      ),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export class AiUnavailableException extends HttpException {
  constructor() {
    super(
      exceptionBody(
        HttpStatus.BAD_GATEWAY,
        'Bad Gateway',
        'The AI assistant is unavailable right now. Please try again or enter it manually.',
        'AI_UNAVAILABLE',
      ),
      HttpStatus.BAD_GATEWAY,
    );
  }
}

export class AiInvalidOutputException extends HttpException {
  constructor() {
    super(
      exceptionBody(
        HttpStatus.BAD_GATEWAY,
        'Bad Gateway',
        "The assistant gave an answer we couldn't use. Please try again or enter it manually.",
        'AI_INVALID_OUTPUT',
      ),
      HttpStatus.BAD_GATEWAY,
    );
  }
}
