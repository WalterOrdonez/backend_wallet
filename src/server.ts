import { createApp } from './app';
import { readEnv } from './config/env';
import { FirebaseTokenVerifier, getFirebaseFirestore } from './infrastructure/firestore/firestore-client';
import { FirestoreTransactionRunner } from './infrastructure/firestore/firestore-transaction-runner';
import { FirestoreWalletReader } from './infrastructure/firestore/firestore-wallet-reader';

/** Punto de arranque: cablea Firestore y la verificación de tokens, y abre el puerto. */
const db = getFirebaseFirestore();
const app = createApp({
  runner: new FirestoreTransactionRunner(db),
  reader: new FirestoreWalletReader(db),
  verifier: new FirebaseTokenVerifier(),
});
const { port } = readEnv();
app.listen(port, () => console.log(`Wallet Transfers API escuchando en el puerto ${port}`));
