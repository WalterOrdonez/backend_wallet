import { Firestore } from 'firebase-admin/firestore';
import { DirectoryEntry, TransactionRecord, TransferRecord, WalletReader } from '../../application/ports';
import { ACCOUNT_PRODUCT_TYPE, ProductRecord } from '../../domain/transfer-validation';
import { directoryFromDoc, paths, productFromDoc, transactionFromDoc, transferFromDoc } from './mappers';

/** Lecturas de solo consulta: nunca escribe (SPEC-003 R6). */
export class FirestoreWalletReader implements WalletReader {
  constructor(private readonly db: Firestore) {}

  async listAccounts(uid: string): Promise<ProductRecord[]> {
    const snap = await paths.products(this.db, uid).where('productType', '==', ACCOUNT_PRODUCT_TYPE).get();
    return snap.docs.map((d) => productFromDoc(uid, d.id, d.data()));
  }

  async getProduct(uid: string, productId: string): Promise<ProductRecord | null> {
    const snap = await paths.product(this.db, uid, productId).get();
    return snap.exists ? productFromDoc(uid, productId, snap.data() ?? {}) : null;
  }

  async getDirectoryEntry(accountNumber: string): Promise<DirectoryEntry | null> {
    const snap = await paths.account(this.db, accountNumber).get();
    return snap.exists ? directoryFromDoc(snap.data() ?? {}) : null;
  }

  async getTransfer(uid: string, transferId: string): Promise<TransferRecord | null> {
    const snap = await paths.transfer(this.db, uid, transferId).get();
    return snap.exists ? transferFromDoc(transferId, snap.data() ?? {}) : null;
  }

  async listTransactions(uid: string, productId: string, limit: number): Promise<TransactionRecord[]> {
    const snap = await paths.transactions(this.db, uid, productId).orderBy('date', 'desc').limit(limit).get();
    return snap.docs.map((d) => transactionFromDoc(d.id, d.data()));
  }
}
