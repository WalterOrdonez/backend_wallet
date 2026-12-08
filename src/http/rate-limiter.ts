import { RequestHandler } from 'express';
import { DomainError } from '../domain/errors';

export interface RateLimiterOptions {
  /** Solicitudes permitidas por ventana. Por defecto 20 (SPEC-004 R14). */
  limit?: number;
  /** Ventana en milisegundos. Por defecto 1 minuto. */
  windowMs?: number;
  clock?: () => Date;
}

/**
 * Limita las solicitudes por uid con una ventana deslizante. Va después de la autenticación.
 * Una solicitud rechazada no cuenta para la ventana.
 */
export function createRateLimiter({ limit = 20, windowMs = 60_000, clock = () => new Date() }: RateLimiterOptions = {}): RequestHandler {
  const hits = new Map<string, number[]>();
  return (_req, res, next) => {
    const uid = res.locals.uid as string;
    const now = clock().getTime();
    // Con muchos uids distintos se descartan los que ya no tienen solicitudes recientes.
    if (hits.size > 1000) {
      for (const [key, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(key);
    }
    const recent = (hits.get(uid) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(uid, recent);
      return next(new DomainError('RATE_LIMITED'));
    }
    recent.push(now);
    hits.set(uid, recent);
    next();
  };
}
