/**
 * Fake mínimo del Firestore del Admin SDK para probar los adaptadores sin emulador.
 * Soporta doc/collection, get, where ==, orderBy, limit y runTransaction con commit atómico.
 * La contención real entre transacciones solo se prueba con el emulador.
 */
type Doc = Record<string, unknown>;

class FakeDocRef {
  constructor(private readonly store: Map<string, Doc>, readonly path: string) {}
  get id() { return this.path.split('/').pop() as string; }
  async get() { return this.snapshot(); }
  snapshot() {
    const data = this.store.get(this.path);
    return { exists: data !== undefined, id: this.id, data: () => (data ? { ...data } : undefined) };
  }
}

class FakeQuery {
  constructor(
    private readonly store: Map<string, Doc>,
    private readonly prefix: string,
    private readonly filters: Array<[string, unknown]> = [],
    private readonly order?: [string, 'asc' | 'desc'],
    private readonly max?: number,
  ) {}
  where(field: string, _op: '==', value: unknown) {
    return new FakeQuery(this.store, this.prefix, [...this.filters, [field, value]], this.order, this.max);
  }
  orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
    return new FakeQuery(this.store, this.prefix, this.filters, [field, dir], this.max);
  }
  limit(n: number) {
    return new FakeQuery(this.store, this.prefix, this.filters, this.order, n);
  }
  async get() {
    let entries = [...this.store.entries()].filter(
      ([path]) => path.startsWith(`${this.prefix}/`) && !path.slice(this.prefix.length + 1).includes('/'),
    );
    entries = entries.filter(([, d]) => this.filters.every(([f, v]) => d[f] === v));
    if (this.order) {
      const [field, dir] = this.order;
      const key = (d: Doc) => (d[field] instanceof Date ? (d[field] as Date).getTime() : (d[field] as number));
      entries.sort(([, a], [, b]) => (dir === 'asc' ? key(a) - key(b) : key(b) - key(a)));
    }
    if (this.max !== undefined) entries = entries.slice(0, this.max);
    return {
      docs: entries.map(([path, d]) => ({ id: path.split('/').pop() as string, data: () => ({ ...d }) })),
    };
  }
}

class FakeTransaction {
  private readonly writes: Array<() => void> = [];
  constructor(private readonly store: Map<string, Doc>) {}
  async get(ref: FakeDocRef) { return ref.snapshot(); }
  update(ref: FakeDocRef, data: Doc) {
    this.writes.push(() => this.store.set(ref.path, { ...this.store.get(ref.path), ...data }));
  }
  create(ref: FakeDocRef, data: Doc) {
    this.writes.push(() => {
      if (this.store.has(ref.path)) throw new Error('ya existe');
      this.store.set(ref.path, { ...data });
    });
  }
  commit() { this.writes.forEach((w) => w()); }
}

export class FakeFirestore {
  private readonly store = new Map<string, Doc>();
  failOnCommit = false;

  seed(path: string, data: Doc) { this.store.set(path, data); }
  data(path: string): Doc | undefined { return this.store.get(path); }

  doc(path: string) { return new FakeDocRef(this.store, path); }
  collection(path: string) { return new FakeQuery(this.store, path); }

  async runTransaction<T>(work: (t: FakeTransaction) => Promise<T>): Promise<T> {
    const t = new FakeTransaction(this.store);
    const result = await work(t);
    if (this.failOnCommit) throw new Error('commit fallido');
    t.commit();
    return result;
  }
}
