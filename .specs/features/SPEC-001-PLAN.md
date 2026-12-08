# Plan · SPEC-001 · Transferencia entre cuentas de la misma moneda

## Contrato (API)
Definido en [`../contracts/openapi.yml`](../contracts/openapi.yml):
- `POST /transfers` → `TransferRequest` / `TransferResult`
- Errores → `ErrorResult`

## Flujo
```
1. Verificar identidad (uid)          (ADR-007)      → si falla: UNAUTHENTICATED
2. Validar forma y monto              (R3)           → INVALID_REQUEST / INVALID_AMOUNT
3. runTransaction (ADR-001)
   a. tx.get(transfers/{id})          (R10)          → existe: resultado original o IDEMPOTENCY_CONFLICT
   b. tx.get(producto origen)         (R1)           → PRODUCT_NOT_FOUND / INVALID_PRODUCT_TYPE
   c. Resolver destino                (R1, R7)       → propio: tx.get(products/{id})
                                                       tercero: tx.get(accounts/{n}) → tx.get(producto)
   d. Validar: distinto, moneda, límite, saldo (R2, R4, R5, R6)
   e. Calcular destinationAmount      (R8)           → misma moneda: igual; si no, SPEC-002
   f. Escribir cinco documentos       (R9, R12-R14)
4. Devolver TransferResult            (R11)
```
Todas las lecturas van antes de cualquier escritura (regla de Firestore).

## Estructura de datos
```
users/{uid}/transfers/{transferId}                 (solo creación)
users/{uid}/products/{productId}                   balance, currency, productType, accountNumber, holderName
users/{ownerUid}/products/{productId}/transactions/{transferId}_debit | _credit
accounts/{accountNumber}                           uid, productId, holderName (solo lectura)
```
Las transferencias viven en el espacio del emisor. El receptor ve solo su transacción de crédito.

## Concurrencia y conflictos
- Dos transferencias sobre el mismo saldo: Firestore reintenta la transacción y el saldo se valida con el valor actualizado (ADR-001). _(R6, INV-1)_
- Idempotencia por el documento `transfers/{id}` dentro de la misma transacción (ADR-002). _(R10)_
- El callback de `runTransaction` no tiene efectos secundarios fuera de la transacción.

## Fallos
- Cualquier error antes del commit: Firestore descarta las escrituras; no hay compensación (ADR-001). _(R9)_
- Error no clasificado: `INTERNAL`, sin detalles.

## Errores (mapeo regla → código)
| Regla | Condición | Código | HTTP |
|---|---|---|---|
| ADR-007 | Token ausente o inválido | `UNAUTHENTICATED` | 401 |
| — | Solicitud mal formada | `INVALID_REQUEST` | 400 |
| R3 | Monto ≤ 0 o no entero | `INVALID_AMOUNT` | 422 |
| R1 | Origen no existe o no es del titular | `PRODUCT_NOT_FOUND` | 404 |
| R1 | Origen o destino no es `Account` | `INVALID_PRODUCT_TYPE` | 422 |
| R7 | Cuenta de tercero no encontrada | `ACCOUNT_NOT_FOUND` | 404 |
| R4 | Origen igual al destino | `SAME_ACCOUNT` | 422 |
| R2 | Moneda no soportada | `UNSUPPORTED_CURRENCY` | 422 |
| R5 | Monto mayor al máximo | `AMOUNT_OVER_LIMIT` | 422 |
| R6 | Saldo insuficiente | `INSUFFICIENT_FUNDS` | 422 |
| R10 | Mismo id, distintos datos | `IDEMPOTENCY_CONFLICT` | 409 |
| — | Error no clasificado (fail-closed) | `INTERNAL` | 500 |

## Decisiones técnicas (ADR)
| Decisión | ADR | Regla |
|---|---|---|
| Atomicidad con `runTransaction` | [ADR-001](../adr/ADR-001-atomicidad-run-transaction.md) | R9 |
| Idempotencia por id de transferencia | [ADR-002](../adr/ADR-002-idempotencia-id-de-transferencia.md) | R10 |
| Dinero como enteros (centavos) | [ADR-003](../adr/ADR-003-dinero-como-enteros.md) | R3, R6, R14 |
| Orden de validaciones fail-fast | [ADR-005](../adr/ADR-005-orden-validaciones.md) | R1→R7 |
| Backend puente MCP–Firestore | [ADR-006](../adr/ADR-006-backend-puente-mcp-firestore.md) | R12, R13 |
| Identidad del titular | [ADR-007](../adr/ADR-007-identidad-del-titular.md) | R1 |
