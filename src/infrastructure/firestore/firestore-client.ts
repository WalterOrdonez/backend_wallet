import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { TokenVerifier } from '../../application/ports';
import { DomainError } from '../../domain/errors';

/**
 * Inicializa el Admin SDK una sola vez. Las credenciales salen del entorno
 * (FIREBASE_SERVICE_ACCOUNT_JSON o GOOGLE_APPLICATION_CREDENTIALS); nunca del repositorio.
 */
export function getFirebaseFirestore(): Firestore {
  if (getApps().length === 0) {
    const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    initializeApp(json ? { credential: cert(JSON.parse(json)) } : undefined);
  }
  return getFirestore();
}

/** Verificador de ID tokens de Firebase Auth (ADR-007). */
export class FirebaseTokenVerifier implements TokenVerifier {
  async verify(token: string): Promise<string> {
    try {
      return (await getAuth().verifyIdToken(token)).uid;
    } catch {
      throw new DomainError('UNAUTHENTICATED');
    }
  }
}
