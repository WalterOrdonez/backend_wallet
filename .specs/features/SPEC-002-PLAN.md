# Plan · SPEC-002 · Transferencia entre cuentas con conversión de moneda

## Contrato (API)
Definido en [`../contracts/openapi.yml`](../contracts/openapi.yml):
- `POST /transfers` → el mismo endpoint de SPEC-001; la conversión se decide por las monedas de las cuentas.
- `POST /transfers/quote` → `TransferQuote` (SPEC-003 R3).

## Flujo
Igual al de SPEC-001; cambia el paso 3e:
```
3e. Calcular destinationAmount (R3)
    · misma moneda      → destinationAmount = amount, rate = 1
    · usd → quetzal     → amount × 8, rate = 8
    · quetzal → usd     → floor((amount × 2 + 8) / 16), rate = 8   (half-up, ADR-004)
    · destinationAmount == 0 → INVALID_AMOUNT (R3)
```
La validación de saldo y de límite usa `amount` en moneda del origen (R4).

## Errores (mapeo regla → código)
| Regla | Condición | Código |
|---|---|---|
| R1 | Moneda no soportada | `UNSUPPORTED_CURRENCY` |
| R3 | Monto convertido igual a 0 | `INVALID_AMOUNT` |
| R4 | Saldo insuficiente en la moneda origen | `INSUFFICIENT_FUNDS` |
| R4 | Monto mayor al máximo | `AMOUNT_OVER_LIMIT` |
| R7 | Mismo id, distintos datos | `IDEMPOTENCY_CONFLICT` |
| — | Error no clasificado | `INTERNAL` |

## Decisiones técnicas (ADR)
| Decisión | ADR | Regla |
|---|---|---|
| Tasa fija y redondeo half-up | [ADR-004](../adr/ADR-004-tasa-fija-y-redondeo.md) | R2, R3 |
| Dinero como enteros | [ADR-003](../adr/ADR-003-dinero-como-enteros.md) | R3 |
| Atomicidad con `runTransaction` | [ADR-001](../adr/ADR-001-atomicidad-run-transaction.md) | R6 |
| Idempotencia por id | [ADR-002](../adr/ADR-002-idempotencia-id-de-transferencia.md) | R7 |
