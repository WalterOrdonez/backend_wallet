import { RequestHandler } from 'express';
import { TokenVerifier } from '../application/ports';
import { DomainError } from '../domain/errors';

/**
 * Verifica el ID token de Firebase del encabezado Authorization: Bearer (ADR-007)
 * y deja el uid en res.locals.uid. Ninguna ruta lee un uid del cuerpo o de la URL.
 */
export function authMiddleware(verifier: TokenVerifier): RequestHandler {
  return async (req, res, next) => {
    try {
      const match = /^Bearer (\S+)$/.exec(req.header('authorization') ?? '');
      if (!match) throw new DomainError('UNAUTHENTICATED');
      res.locals.uid = await verifier.verify(match[1]);
      next();
    } catch (err) {
      next(err instanceof DomainError ? err : new DomainError('UNAUTHENTICATED'));
    }
  };
}
