import { ErrorRequestHandler, RequestHandler } from 'express';
import { DomainError, ErrorCode, HTTP_STATUS_BY_CODE } from '../domain/errors';

/** Respuesta de error del contrato (ErrorResult): solo el código, nunca detalles internos. */
function sendError(res: Parameters<RequestHandler>[1], code: ErrorCode): void {
  res.status(HTTP_STATUS_BY_CODE[code]).json({ code });
}

/** Ruta inexistente. */
export const notFoundHandler: RequestHandler = (_req, res) => sendError(res, 'INVALID_REQUEST');

/**
 * Traduce errores a la respuesta del contrato. Los de dominio conservan su código;
 * un JSON mal formado es INVALID_REQUEST; cualquier otro es INTERNAL (fail-closed).
 */
export const errorMiddleware: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof DomainError) return sendError(res, err.code);
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') return sendError(res, 'INVALID_REQUEST');
  console.error('Error no clasificado', err?.name);
  return sendError(res, 'INTERNAL');
};
