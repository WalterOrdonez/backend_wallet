# ADR-001 · Atomicidad con `runTransaction` de Firestore
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-2
- **Specs:** SPEC-001 (R9), SPEC-002 (R6)

## Contexto
Una transferencia cambia cinco documentos: el saldo del origen, el saldo del destino, el
documento de la transferencia y una transacción por cada lado. Todo debe aplicarse o nada.
Todos los documentos viven en la misma base Firestore, así que no hay pasos externos que
compensar.

## Decisión
Ejecutar la transferencia en **una sola `runTransaction`** del Admin SDK: primero todas las
lecturas (origen, destino, `transfers/{id}`), luego las validaciones y al final las cinco
escrituras. No hay saga ni compensaciones.

- Firestore detecta la contención (dos transferencias sobre el mismo saldo) y reintenta la
  transacción; las lecturas se rehacen y el saldo se vuelve a validar. Así INV-1 se mantiene
  sin bloqueos propios.
- Si una validación falla dentro de la transacción, se lanza el error de dominio y no se
  escribe nada.
- Límite de Firestore: 500 escrituras por transacción. Aquí son 5.

## Consecuencias
- (+) Un solo camino de implementación y de prueba.
- (+) Consistencia fuerte entre saldos, transferencia y transacciones.
- (−) Los reintentos de Firestore pueden ejecutar el callback varias veces: el callback no
  debe tener efectos secundarios fuera de la transacción.
- (−) Las pruebas de carrera real requieren el emulador, no un fake en memoria.
