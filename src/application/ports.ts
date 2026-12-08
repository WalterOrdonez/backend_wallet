import { ProductRecord } from '../domain/transfer-validation';
import { Currency } from '../domain/currency';

export type TransferType = 'own' | 'third_party';

/** Transferencia tal como se guarda en users/{uid}/transfers/{transferId}. Montos en centavos. */
export interface TransferRecord {
  readonly transferId: string;
  readonly type: TransferType;
  readonly status: 'approved';
  readonly reference: string;
  readonly date: Date;
  readonly rate: number;
  readonly sourceProductId: string;
  readonly sourceAccountNumber: string;
  readonly sourceCurrency: Currency;
  readonly amountMinor: number;
  readonly destinationUid: string;
  readonly destinationProductId: string;
  readonly destinationAccountNumber: string;
  readonly destinationCurrency: Currency;
  readonly destinationAmountMinor: number;
}

/** Transacción (movimiento) de un lado de la transferencia. */
export interface TransactionRecord {
  readonly id: string;
  readonly transferId: string;
  readonly type: 'debit' | 'credit';
  readonly status: 'approved';
  readonly currency: Currency;
  readonly amountMinor: number;
  readonly title: string;
  readonly date: Date;
}

export interface DirectoryEntry {
  readonly uid: string;
  readonly productId: string;
  readonly holderName: string;
}

/**
 * Operaciones dentro de una transacción atómica. Todas las lecturas deben hacerse
 * antes de la primera escritura (regla de Firestore).
 */
export interface TransferTx {
  getTransfer(uid: string, transferId: string): Promise<TransferRecord | null>;
  getProduct(uid: string, productId: string): Promise<ProductRecord | null>;
  getDirectoryEntry(accountNumber: string): Promise<DirectoryEntry | null>;
  setBalance(uid: string, productId: string, balanceMinor: number): void;
  createTransfer(uid: string, transfer: TransferRecord): void;
  createTransaction(uid: string, productId: string, transaction: TransactionRecord): void;
}

/** Lecturas disponibles tanto dentro de una transacción como fuera de ella. */
export type PartyReader = Pick<TransferTx, 'getProduct' | 'getDirectoryEntry'>;

/** Lecturas fuera de transacción para las consultas (SPEC-003). No escribe nunca. */
export interface WalletReader extends PartyReader {
  listAccounts(uid: string): Promise<ProductRecord[]>;
  getTransfer(uid: string, transferId: string): Promise<TransferRecord | null>;
  /** Movimientos de un producto, del más reciente al más antiguo. */
  listTransactions(uid: string, productId: string, limit: number): Promise<TransactionRecord[]>;
}

/** Verifica el token del titular y devuelve su uid (ADR-007). */
export interface TokenVerifier {
  verify(token: string): Promise<string>;
}

/** Ejecuta un callback de forma atómica: todas las escrituras se aplican o ninguna (INV-2). */
export interface TransactionRunner {
  run<T>(work: (tx: TransferTx) => Promise<T>): Promise<T>;
}
