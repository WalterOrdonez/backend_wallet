# Feature: Transferencia entre cuentas de la misma moneda (SPEC-001)
> Estado: **Pendiente**. Equivale a SPEC-007 del frontend (R10 con misma moneda), ejecutada desde el backend.

## Contexto y objetivo
Mover dinero entre dos cuentas de la misma moneda (`quetzal` o `usd`): entre cuentas propias del titular o hacia la cuenta de un tercero por número de cuenta. El backend recibe la solicitud del MCP y escribe en Firestore con la misma estructura y las mismas reglas que el frontend (ADR-006).

## Historia
Como titular, quiero que un agente transfiera dinero desde una de mis cuentas a otra mía o a un tercero, para mover mi dinero sin abrir la app y que el movimiento quede igual que si lo hubiera hecho yo.

## Reglas de negocio
### Entrada y validación
R1. Origen y destino deben ser productos `Account`; las tarjetas no participan. El origen pertenece al titular autenticado. El destino es una cuenta propia (por `productId`) o de un tercero (por número de cuenta). _(INV-1)_
R2. Las monedas deben ser `quetzal` o `usd`; si un producto no tiene `currency` se trata como `quetzal`. Cualquier otro valor se rechaza con `UNSUPPORTED_CURRENCY`. _(INV-3)_
R3. El monto es un entero en centavos (`amountMinor`) y mayor que cero; si no, `INVALID_AMOUNT`. _(ADR-003)_
R4. Origen y destino deben ser cuentas distintas; si no, `SAME_ACCOUNT`.
R5. El monto no puede superar el máximo por operación: Q 10,000.00 (`1000000` centavos) o su equivalente en la moneda del origen (US$ 1,250.00). Si lo supera, `AMOUNT_OVER_LIMIT`. No hay límite diario ni comisión.
R6. El monto no puede superar el saldo del origen; si no, `INSUFFICIENT_FUNDS`. No hay sobregiro. _(INV-1)_
R7. El tercero se resuelve con `accounts/{número}`. Si no existe, o el producto al que apunta no es una cuenta con ese número, `ACCOUNT_NOT_FOUND` sin dar más detalle.
### Ejecución
R8. Si las monedas del origen y del destino son iguales, el destino recibe el mismo monto y la tasa guardada es `1`. Si difieren, aplica SPEC-002.
R9. La operación es atómica: en una sola `runTransaction` se escriben cinco documentos o ninguno: saldo del origen, saldo del destino, `transfers/{id}` y una transacción por cada lado. _(INV-2)_
R10. Es idempotente por `transferId`: el mismo id con los mismos datos devuelve el resultado original sin escribir; el mismo id con datos distintos da `IDEMPOTENCY_CONFLICT`. Los ids de las transacciones son `{id}_debit` y `{id}_credit`. _(INV-2)_
R11. Toda transferencia exitosa queda `approved`. Las rechazadas no escriben ningún documento. Un error no clasificado devuelve `INTERNAL`. _(INV-2)_
### Documentos que se escriben
R12. `users/{uid}/transfers/{id}` guarda: `type` (`own` o `third_party`), `status`, `reference` (los primeros 8 caracteres del `transferId`), `date` (hora del servidor), `rate`, `sourceProductId`, `sourceAccountNumber`, `sourceCurrency`, `amount`, `destinationUid`, `destinationProductId`, `destinationAccountNumber`, `destinationCurrency`, `destinationAmount`.
R13. Las transacciones llevan `transferId`, `type` (`debit` o `credit`), `status` `approved`, `currency` y `amount` de su lado, y un `title` fijo: "Transferencia enviada" o "Transferencia recibida". La transacción de débito vive en el producto origen y la de crédito en el producto destino (aunque sea de otro usuario).
R14. Los saldos y los montos se guardan con 2 decimales (`centavos / 100`). _(ADR-003)_

## Fuera de alcance
Pagos de servicios, transferencias programadas, favoritos, límite diario, comisiones, transferencias a tarjetas, concepto o nota, notificación push al receptor, reversos y cancelaciones.

## Referencias
Frontend: `SPEC-007-transferencias.md`, `ADR-016`. ADR: 001, 002, 003, 005, 006.
