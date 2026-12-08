import {
  DirectoryEntry,
  TransactionRecord,
  TransactionRunner,
  TransferRecord,
  TransferTx,
  WalletReader,
} from '../../src/application/ports';
import { ProductRecord } from '../../src/domain/transfer-validation';

/**
 * Almacén en memoria que imita las garantías de Firestore para las pruebas:
 * escrituras en buffer que se aplican solo al terminar bien, lecturas antes de escribir
 * y ejecución serializada (como el reintento de runTransaction ante contención).
 * También hace de WalletReader para las consultas.
 */
export class InMemoryStore implements TransactionRunner, WalletReader {
  products = new Map<string, ProductRecord>();
  transfers = new Map<string, TransferRecord>();
  transactions = new Map<string, TransactionRecord>();
  directory = new Map<string, DirectoryEntry>();
  /** Si se define, la escritura que lo cumpla lanza un error (simula un fallo a mitad de camino). */
  failOnWrite?: (kind: string, key: string) => boolean;
  private queue: Promise<unknown> = Promise.resolve();

  addProduct(p: Partial<ProductRecord> & { uid: string; productId: string }): ProductRecord {
    const full: ProductRecord = {
      productType: 'Account',
      balanceMinor: 0,
      currency: 'quetzal',
      accountNumber: p.productId,
      holderName: 'Walter Ordóñez',
      ...p,
    };
    this.products.set(`${full.uid}/${full.productId}`, full);
    return full;
  }

  balance(uid: string, productId: string): number {
    return this.products.get(`${uid}/${productId}`)!.balanceMinor;
  }

  // --- WalletReader (consultas, sin escribir)
  async listAccounts(uid: string): Promise<ProductRecord[]> {
    return [...this.products.values()].filter((p) => p.uid === uid);
  }
  async getProduct(uid: string, productId: string): Promise<ProductRecord | null> {
    return this.products.get(`${uid}/${productId}`) ?? null;
  }
  async getDirectoryEntry(accountNumber: string): Promise<DirectoryEntry | null> {
    return this.directory.get(accountNumber) ?? null;
  }
  async getTransfer(uid: string, transferId: string): Promise<TransferRecord | null> {
    return this.transfers.get(`${uid}/${transferId}`) ?? null;
  }
  async listTransactions(uid: string, productId: string, limit: number): Promise<TransactionRecord[]> {
    return [...this.transactions.entries()]
      .filter(([key]) => key.startsWith(`${uid}/${productId}/`))
      .map(([, t]) => t)
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, limit);
  }

  // --- TransactionRunner
  run<T>(work: (tx: TransferTx) => Promise<T>): Promise<T> {
    const result = this.queue.then(() => this.execute(work));
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async execute<T>(work: (tx: TransferTx) => Promise<T>): Promise<T> {
    const staged: Array<() => void> = [];
    let wrote = false;
    const guardWrite = (kind: string, key: string) => {
      wrote = true;
      if (this.failOnWrite?.(kind, key)) throw new Error('fallo simulado de escritura');
    };
    const guardRead = () => {
      if (wrote) throw new Error('lectura después de una escritura');
    };
    const tx: TransferTx = {
      getTransfer: async (uid, id) => (guardRead(), this.getTransfer(uid, id)),
      getProduct: async (uid, id) => (guardRead(), this.getProduct(uid, id)),
      getDirectoryEntry: async (n) => (guardRead(), this.getDirectoryEntry(n)),
      setBalance: (uid, id, balanceMinor) => {
        guardWrite('balance', `${uid}/${id}`);
        staged.push(() => this.products.set(`${uid}/${id}`, { ...this.products.get(`${uid}/${id}`)!, balanceMinor }));
      },
      createTransfer: (uid, t) => {
        guardWrite('transfer', `${uid}/${t.transferId}`);
        staged.push(() => this.transfers.set(`${uid}/${t.transferId}`, t));
      },
      createTransaction: (uid, productId, t) => {
        guardWrite('transaction', t.id);
        staged.push(() => this.transactions.set(`${uid}/${productId}/${t.id}`, t));
      },
    };
    const value = await work(tx);
    staged.forEach((apply) => apply());
    return value;
  }
}
