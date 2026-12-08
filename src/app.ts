import express, { Express, Request } from 'express';
import { ACCOUNT_NUMBER_PATTERN, createTransfer, ID_PATTERN } from './application/create-transfer';
import { TokenVerifier, TransactionRunner, WalletReader } from './application/ports';
import { getTransfer, listAccounts, listTransactions, lookupAccount, parseLimit, quoteTransfer } from './application/queries';
import { DomainError } from './domain/errors';
import { authMiddleware } from './http/auth-middleware';
import { errorMiddleware, notFoundHandler } from './http/error-middleware';
import { toTransactionResult, toTransferResult } from './http/serializers';

export interface AppDependencies {
  runner: TransactionRunner;
  reader: WalletReader;
  verifier: TokenVerifier;
  clock?: () => Date;
}

/** Cuerpo JSON como objeto; cualquier otra forma es INVALID_REQUEST. */
function bodyOf(req: Request): Record<string, unknown> {
  const body: unknown = req.body ?? {};
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new DomainError('INVALID_REQUEST');
  return body as Record<string, unknown>;
}

/** Parámetro de ruta que forma parte de una ruta de Firestore: debe ser un id seguro. */
function param(req: Request, name: string, pattern: RegExp): string {
  const value = req.params[name];
  if (typeof value !== 'string' || !pattern.test(value)) throw new DomainError('INVALID_REQUEST');
  return value;
}

/** Crea la app Express (exportable para Supertest, sin abrir puerto). */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(authMiddleware(deps.verifier));
  const uidOf = (res: { locals: Record<string, unknown> }) => res.locals.uid as string;

  const create = createTransfer(deps.runner, deps.clock);
  const quote = quoteTransfer(deps.reader);

  app.get('/accounts', async (_req, res) => {
    res.json(await listAccounts(deps.reader)(uidOf(res)));
  });

  app.get('/accounts/:productId/transactions', async (req, res) => {
    const productId = param(req, 'productId', ID_PATTERN);
    const limit = parseLimit(req.query.limit);
    const items = await listTransactions(deps.reader)(uidOf(res), productId, limit);
    res.json(items.map(toTransactionResult));
  });

  app.get('/directory/:accountNumber', async (req, res) => {
    res.json(await lookupAccount(deps.reader)(param(req, 'accountNumber', ACCOUNT_NUMBER_PATTERN)));
  });

  // Solo se leen los campos conocidos: cualquier tasa enviada en el cuerpo se ignora (INV-4).
  app.post('/transfers/quote', async (req, res) => {
    const b = bodyOf(req);
    res.json(
      await quote({
        uid: uidOf(res),
        sourceProductId: b.sourceProductId,
        destinationProductId: b.destinationProductId,
        destinationAccountNumber: b.destinationAccountNumber,
        amountMinor: b.amountMinor,
      }),
    );
  });

  app.post('/transfers', async (req, res) => {
    const b = bodyOf(req);
    const { transfer, created } = await create({
      uid: uidOf(res),
      transferId: b.transferId,
      sourceProductId: b.sourceProductId,
      destinationProductId: b.destinationProductId,
      destinationAccountNumber: b.destinationAccountNumber,
      amountMinor: b.amountMinor,
    });
    res.status(created ? 201 : 200).json(toTransferResult(transfer));
  });

  app.get('/transfers/:transferId', async (req, res) => {
    const transfer = await getTransfer(deps.reader)(uidOf(res), param(req, 'transferId', ID_PATTERN));
    res.json(toTransferResult(transfer));
  });

  app.use(notFoundHandler);
  app.use(errorMiddleware);
  return app;
}
