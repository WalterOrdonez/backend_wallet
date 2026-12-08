import { DomainError } from '../../../src/domain/errors';

const verifyIdToken = jest.fn();
const initializeApp = jest.fn();
const getApps = jest.fn();
const cert = jest.fn((x) => x);

jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken }) }));
jest.mock('firebase-admin/app', () => ({ initializeApp, getApps, cert }));
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({ fake: true }) }));

import { FirebaseTokenVerifier, getFirebaseFirestore } from '../../../src/infrastructure/firestore/firestore-client';

describe('FirebaseTokenVerifier (ADR-007)', () => {
  it('devuelve el uid del token verificado', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'u1' });
    await expect(new FirebaseTokenVerifier().verify('t')).resolves.toBe('u1');
  });
  it('token inválido: UNAUTHENTICATED', async () => {
    verifyIdToken.mockRejectedValue(new Error('expirado'));
    await expect(new FirebaseTokenVerifier().verify('t')).rejects.toThrow(new DomainError('UNAUTHENTICATED'));
  });
});

describe('getFirebaseFirestore', () => {
  afterEach(() => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    jest.clearAllMocks();
  });
  it('inicializa una sola vez con las credenciales del entorno', () => {
    getApps.mockReturnValue([]);
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = '{"project_id":"p"}';
    expect(getFirebaseFirestore()).toEqual({ fake: true });
    expect(cert).toHaveBeenCalledWith({ project_id: 'p' });
    expect(initializeApp).toHaveBeenCalledTimes(1);
  });
  it('sin JSON usa las credenciales por defecto', () => {
    getApps.mockReturnValue([]);
    getFirebaseFirestore();
    expect(initializeApp).toHaveBeenCalledWith(undefined);
  });
  it('no vuelve a inicializar si ya hay una app', () => {
    getApps.mockReturnValue([{}]);
    getFirebaseFirestore();
    expect(initializeApp).not.toHaveBeenCalled();
  });
});
