export type ErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_URL'
  | 'URL_POLICY_BLOCKED'
  | 'DUPLICATE_SUBMISSION'
  | 'DUPLICATE_REPORT'
  | 'RATE_LIMITED'
  | 'TEMPORARILY_BLOCKED'
  | 'QUEUE_FULL'
  | 'DAILY_INFERENCE_LIMIT'
  | 'UNREADABLE_SOURCE'
  | 'FETCH_TIMEOUT'
  | 'SOURCE_TOO_LARGE'
  | 'UNSUPPORTED_CONTENT_TYPE'
  | 'EXTRACTION_FAILED'
  | 'AI_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'INVALID_AI_OUTPUT'
  | 'AUTH_UNAVAILABLE'
  | 'AUTH_REQUIRED'
  | 'AUTH_INVALID'
  | 'HUMAN_CHECK_REQUIRED'
  | 'HUMAN_CHECK_FAILED'
  | 'HUMAN_CHECK_UNAVAILABLE'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status = 400,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function publicError(error: unknown): {
  code: ErrorCode;
  message: string;
  retryAfterSeconds?: number;
} {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message.slice(0, 240),
      ...(error.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: error.retryAfterSeconds }),
    };
  }
  return { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' };
}
