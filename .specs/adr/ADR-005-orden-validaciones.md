# ADR-005 · Orden de validaciones fail-fast
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-3
- **Specs:** SPEC-001 (R1..R7), SPEC-002 (R1, R4)

## Contexto
Una solicitud puede incumplir varias reglas a la vez. La respuesta debe ser determinista y
barata: lo que no requiere leer Firestore se valida antes de abrir la transacción.

## Decisión
Se valida en este orden y se devuelve el **primer** error:

1. **Forma de la solicitud** (sin Firestore): `transferId`, ids y número de cuenta presentes
   y bien formados → `INVALID_REQUEST`.
2. **Monto**: entero, mayor que cero → `INVALID_AMOUNT`.
3. **Dentro de `runTransaction`** (con lecturas):
   1. Idempotencia sobre `transfers/{id}` → resultado original o `IDEMPOTENCY_CONFLICT`.
   2. Origen existe, es del titular y es `Account` → `PRODUCT_NOT_FOUND` / `INVALID_PRODUCT_TYPE`.
   3. Destino existe y es `Account` (propio por `productId`; tercero por directorio) →
      `ACCOUNT_NOT_FOUND` / `INVALID_PRODUCT_TYPE`.
   4. Origen distinto de destino → `SAME_ACCOUNT`.
   5. Monedas soportadas (`quetzal` o `usd`; sin `currency` se asume `quetzal`) →
      `UNSUPPORTED_CURRENCY`.
   6. Monto menor o igual al máximo por operación → `AMOUNT_OVER_LIMIT`.
   7. Monto menor o igual al saldo del origen → `INSUFFICIENT_FUNDS`.
4. **Escritura** de los cinco documentos.
5. Cualquier error no clasificado → `INTERNAL` (fail-closed, sin detalles internos).

## Consecuencias
- (+) Mismo caso de entrada, mismo código de error.
- (+) El saldo, que es lo que más cambia, se valida lo más tarde posible y dentro de la
  transacción (INV-1).
- (−) Dos solicitudes con varios errores solo ven el primero.
