# Plan · SPEC-003 · Consultas

## Contrato (API)
Definido en [`../contracts/openapi.yml`](../contracts/openapi.yml):
- `GET /accounts` → lista de `Account` (R1)
- `GET /directory/{accountNumber}` → `DirectoryEntry` (R2)
- `POST /transfers/quote` → `TransferQuote` (R3)
- `GET /transfers/{transferId}` → `TransferResult` (R4)
- `GET /accounts/{productId}/transactions?limit=` → lista de `Transaction` (R5)

## Flujo
```
Todas: verificar identidad (uid)  (ADR-007)

GET /accounts
  query users/{uid}/products where productType == Account            (R1)
GET /directory/{n}
  get accounts/{n} → get users/{uid}/products/{productId}             (R2)
  valida accountNumber == n → enmascara holderName
POST /transfers/quote
  mismas lecturas y validaciones que SPEC-001/002, sin escribir       (R3)
  reutiliza el mismo caso de uso con modo "solo validar"
GET /transfers/{id}
  get users/{uid}/transfers/{id}                                      (R4)
GET /accounts/{productId}/transactions
  get del producto del titular → query transactions orderBy date desc limit n   (R5)
```

## Reglas de lectura
- `list` solo sobre rutas del propio `uid`. El tercero se lee únicamente con `get` (R6).
- La cotización comparte el código de validación con la ejecución para no divergir (R3).

## Errores (mapeo regla → código)
| Regla | Condición | Código | HTTP |
|---|---|---|---|
| R2 | Cuenta de tercero no encontrada | `ACCOUNT_NOT_FOUND` | 404 |
| R3 | Igual que SPEC-001 y SPEC-002 | ver SPEC-001-PLAN | 422 |
| R4 | Transferencia no existe | `TRANSFER_NOT_FOUND` | 404 |
| R5, R6 | Producto no existe o no es del titular | `PRODUCT_NOT_FOUND` | 404 |
| — | Parámetro `limit` inválido | `INVALID_REQUEST` | 400 |
| — | Error no clasificado | `INTERNAL` | 500 |

## Decisiones técnicas (ADR)
| Decisión | ADR | Regla |
|---|---|---|
| Orden de validaciones (compartido con cotizar) | [ADR-005](../adr/ADR-005-orden-validaciones.md) | R3 |
| Backend puente y estructura de datos | [ADR-006](../adr/ADR-006-backend-puente-mcp-firestore.md) | R1, R2, R5 |
| Identidad del titular | [ADR-007](../adr/ADR-007-identidad-del-titular.md) | R6 |
