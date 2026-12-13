export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly resetsAt?: string;

  constructor(status: number, message: string, details?: { code?: string; resetsAt?: string }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = details?.code;
    this.resetsAt = details?.resetsAt;
  }
}

function readString(body: unknown, key: 'code' | 'resetsAt'): string | undefined {
  if (typeof body !== 'object' || body === null || !(key in body)) return undefined;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}

function extractMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('message' in error)) {
    return undefined;
  }

  const { message } = error;
  if (Array.isArray(message)) {
    return message.join(', ');
  }
  return typeof message === 'string' ? message : undefined;
}

export async function unwrap<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await request;
  if (error !== undefined || data === undefined) {
    throw new ApiError(
      response.status,
      extractMessage(error) ?? response.statusText,
      {
        code: readString(error, 'code'),
        resetsAt: readString(error, 'resetsAt'),
      },
    );
  }
  return data;
}

export async function unwrapVoid(
  request: Promise<{ error?: unknown; response: Response }>,
): Promise<void> {
  const { error, response } = await request;
  if (!response.ok || error !== undefined) {
    throw new ApiError(
      response.status,
      extractMessage(error) ?? response.statusText,
      {
        code: readString(error, 'code'),
        resetsAt: readString(error, 'resetsAt'),
      },
    );
  }
}
