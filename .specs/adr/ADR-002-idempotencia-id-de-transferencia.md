# ADR-002 · Idempotencia por id de transferencia
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-2
- **Specs:** SPEC-001 (R10), SPEC-002 (R7), SPEC-003 (R4)

## Contexto
Un agente MCP o la red pueden reenviar la misma solicitud. Una transferencia no debe
aplicarse dos veces. El frontend ya resuelve esto con el id del documento
`users/{uid}/transfers/{id}` como llave de idempotencia (SPEC-007 R14).

## Decisión
- El cliente (el agente MCP) envía `transferId` en la solicitud. Es obligatorio.
- Dentro de la `runTransaction` se lee `users/{uid}/transfers/{transferId}`:
  - No existe → se ejecuta la transferencia.
  - Existe y los datos (origen, destino, monto) coinciden → se devuelve el resultado
    original sin escribir nada.
  - Existe y los datos difieren → `IDEMPOTENCY_CONFLICT`, sin escribir.
- Los ids de las transacciones son `{transferId}_debit` y `{transferId}_credit`.
- No hay tabla de claves aparte: el propio documento de la transferencia es la clave.

## Consecuencias
- (+) Sin infraestructura extra y compatible con el frontend.
- (+) Una carrera entre dos envíos del mismo id la resuelve Firestore: uno aplica y el
  otro ve el documento al reintentar.
- (−) Las claves no expiran: el documento de la transferencia es también el historial.
