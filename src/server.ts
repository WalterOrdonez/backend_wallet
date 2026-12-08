import { createApp } from './app';
import { readEnv } from './config/env';
import { FirebaseTokenVerifier, getFirebaseFirestore } from './infrastructure/firestore/firestore-client';
import { FirestoreTransactionRunner } from './infrastructure/firestore/firestore-transaction-runner';
import { FirestoreWalletReader } from './infrastructure/firestore/firestore-wallet-reader';
import { ClaudeClient } from './infrastructure/llm/claude-client';

/** Punto de arranque: cablea Firestore, la verificación de tokens y el LLM, y abre el puerto. */
const env = readEnv();
const db = getFirebaseFirestore();
const app = createApp({
  runner: new FirestoreTransactionRunner(db),
  reader: new FirestoreWalletReader(db),
  verifier: new FirebaseTokenVerifier(),
  // Sin LLM_API_KEY el agente queda desactivado; el resto de la API funciona igual.
  llm: env.llmApiKey ? new ClaudeClient({ apiKey: env.llmApiKey, model: env.llmModel }) : undefined,
});
if (!env.llmApiKey) console.warn('LLM_API_KEY no está definida: el agente está desactivado.');
app.listen(env.port, () => console.log(`Wallet Transfers API escuchando en el puerto ${env.port}`));
