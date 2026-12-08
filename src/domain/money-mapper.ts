/**
 * Conversión entre el número decimal que guarda Firestore y centavos enteros (ADR-003).
 * Es el único lugar donde se cruza entre ambas representaciones.
 */
export function toMinor(firestoreValue: number): number {
  return Math.round(firestoreValue * 100);
}

/** Centavos enteros a número con 2 decimales para Firestore. */
export function toFirestoreAmount(amountMinor: number): number {
  return amountMinor / 100;
}