export type ErrorCode =
  | 'INVALID_INPUT'
  | 'DEVICE_ALREADY_DECIDED'
  | 'TOKEN_REQUIRED'
  | 'TOKEN_INVALID'
  | 'CONNECTION_NOT_ALLOWED'
  | 'CONNECTION_ACTION_NOT_ALLOWED'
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
  | 'VERIFIED_EMAIL_REQUIRED'
  | 'CSRF_INVALID'
  | 'JSON_REQUIRED'
  | 'ORIGIN_INVALID'
  | 'ACCOUNT_UNAVAILABLE'
  | 'ACCOUNT_NOT_ACTIVATABLE'
  | 'ACCOUNT_ACTIVATION_REQUIRED'
  | 'ACCOUNT_SUSPENDED'
  | 'POLICY_VERSION_MISMATCH'
  | 'MEMBER_RATE_LIMITED'
  | 'MEMBER_TEMPORARILY_BLOCKED'
  | 'CLAIM_CHALLENGE_REQUIRED'
  | 'CLAIM_PROOF_URL_INVALID'
  | 'CLAIM_PROOF_REDIRECT_BLOCKED'
  | 'CLAIM_PROOF_UNREADABLE'
  | 'CLAIM_PROOF_MISMATCH'
  | 'CLAIM_ACTION_NOT_ALLOWED'
  | 'CLAIM_TRANSFER_NOT_ALLOWED'
  | 'APPEAL_NOT_ALLOWED'
  | 'ORGANIZATION_ACTION_NOT_ALLOWED'
  | 'DISPOSABLE_EMAIL'
  | 'IDEA_ACTION_NOT_ALLOWED'
  | 'REFRESH_PENDING'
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
