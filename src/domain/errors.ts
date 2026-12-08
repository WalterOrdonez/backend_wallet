/** Códigos de error de dominio (contrato ErrorResult). */
export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'INVALID_REQUEST'
  | 'INVALID_AMOUNT'
  | 'PRODUCT_NOT_FOUND'
  | 'INVALID_PRODUCT_TYPE'
  | 'ACCOUNT_NOT_FOUND'
  | 'TRANSFER_NOT_FOUND'
  | 'SAME_ACCOUNT'
  | 'UNSUPPORTED_CURRENCY'
  | 'AMOUNT_OVER_LIMIT'
  | 'INSUFFICIENT_FUNDS'
  | 'IDEMPOTENCY_CONFLICT'
  | 'PROPOSAL_NOT_FOUND'
  | 'PROPOSAL_EXPIRED'
  | 'AGENT_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

/** Estado HTTP asociado a cada código de dominio. */
export const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  INVALID_REQUEST: 400,
  INVALID_AMOUNT: 422,
  PRODUCT_NOT_FOUND: 404,
  INVALID_PRODUCT_TYPE: 422,
  ACCOUNT_NOT_FOUND: 404,
  TRANSFER_NOT_FOUND: 404,
  SAME_ACCOUNT: 422,
  UNSUPPORTED_CURRENCY: 422,
  AMOUNT_OVER_LIMIT: 422,
  INSUFFICIENT_FUNDS: 422,
  IDEMPOTENCY_CONFLICT: 409,
  PROPOSAL_NOT_FOUND: 404,
  PROPOSAL_EXPIRED: 422,
  AGENT_UNAVAILABLE: 502,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Error de dominio: lleva un código estable y nunca detalles internos. */
export class DomainError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'DomainError';
  }
}
