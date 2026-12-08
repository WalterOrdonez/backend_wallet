import { Firestore, Transaction } from 'firebase-admin/firestore';
import { DirectoryEntry, TransactionRecord, TransactionRunner, TransferRecord, TransferTx } from '../../application/ports';
import { toFirestoreAmount } from '../../domain/money-mapper';
import { ProductRecord } from '../../domain/transfer-validation';
import { directoryFromDoc, paths, productFromDoc, transactionToDoc, transferFromDoc, transferToDoc } from './mappers';

/** Operaciones de una transferencia sobre una Transaction de Firestore (ADR-001). */
class FirestoreTransferTx implements TransferTx {
  constructor(
    private readonly db: Firestore,
    private readonly t: Transaction,
  ) {}

  async getTransfer(uid: string, transferId: string): Promise<TransferRecord | null> {
    const snap = await this.t.get(paths.transfer(this.db, uid, transferId));
    return snap.exists ? transferFromDoc(transferId, snap.data() ?? {}) : null;
  }

  async getProduct(uid: string, productId: string): Promise<ProductRecord | null> {
    const snap = await this.t.get(paths.product(this.db, uid, productId));
    return snap.exists ? productFromDoc(uid, productId, snap.data() ?? {}) : null;
  }

  async getDirectoryEntry(accountNumber: string): Promise<DirectoryEntry | null> {
    const snap = await this.t.get(paths.account(this.db, accountNumber));
    return snap.exists ? directoryFromDoc(snap.data() ?? {}) : null;
  }

  setBalance(uid: string, productId: string, balanceMinor: number): void {
    this.t.update(paths.product(this.db, uid, productId), { balance: toFirestoreAmount(balanceMinor) });
  }

  createTransfer(uid: string, transfer: TransferRecord): void {
    this.t.create(paths.transfer(this.db, uid, transfer.transferId), transferToDoc(transfer));
  }

  createTransaction(uid: string, productId: string, tx: TransactionRecord): void {
    this.t.create(paths.transaction(this.db, uid, productId, tx.id), transactionToDoc(tx));
  }
}

/** Ejecuta el trabajo en una sola runTransaction: cinco escrituras o ninguna (INV-2). */
export class FirestoreTransactionRunner implements TransactionRunner {
  constructor(private readonly db: Firestore) {}

  run<T>(work: (tx: TransferTx) => Promise<T>): Promise<T> {
    return this.db.runTransaction((t) => work(new FirestoreTransferTx(this.db, t)));
  }
}
