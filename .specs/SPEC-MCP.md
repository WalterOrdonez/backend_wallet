# .specs/SPEC-MCP.md

## Objetivo
Permitir que un agente opere cuentas a través de este backend sin violar las invariantes de CONSTITUTION.md ni las reglas de features/SPEC-001, SPEC-002 y SPEC-003.

## Tools
| Tool | Endpoint | Spec |
|---|---|---|
| `listar_cuentas` | `GET /accounts` | SPEC-003 R1 |
| `buscar_cuenta_tercero` | `GET /directory/{accountNumber}` | SPEC-003 R2 |
| `cotizar_transferencia` | `POST /transfers/quote` | SPEC-003 R3 |
| `crear_transferencia` | `POST /transfers` | SPEC-001, SPEC-002 |
| `consultar_transferencia` | `GET /transfers/{transferId}` | SPEC-003 R4 |
| `consultar_movimientos` | `GET /accounts/{productId}/transactions` | SPEC-003 R5 |

## Reglas
R1. Ninguna tool deja una cuenta en negativo. _(INV-1)_
R2. `crear_transferencia` es atómica: todo o nada. _(INV-2)_
R3. `crear_transferencia` es idempotente: el agente genera un `transferId` único y lo reutiliza en cada reintento. _(INV-2)_
R4. Solo existen las monedas `quetzal` y `usd`. _(INV-3)_
R5. Ninguna tool acepta una tasa: la conversión siempre usa Q 8 por US$ 1. _(INV-4)_
R6. Si el resultado de `crear_transferencia` es incierto (tiempo agotado), el agente llama a `consultar_transferencia` con el mismo `transferId` antes de reintentar.
R7. Las tools solo ven datos del titular autenticado; del tercero solo reciben el titular enmascarado.
R8. Los errores llegan como códigos de `ErrorResult`; nunca se exponen mensajes ni trazas de Firestore.
