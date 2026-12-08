# Feature: Transferencia entre cuentas con conversión de moneda (SPEC-002)
> Estado: **Pendiente**. Equivale a SPEC-007 R2, R10 y R11 del frontend. Reusa las reglas base de SPEC-001.

## Contexto y objetivo
Mover dinero entre cuentas de monedas distintas (`quetzal` ↔ `usd`) con la tasa fija de Q 8.00 por US$ 1.00. La tasa no tiene vigencia ni cotización: es una constante (ADR-004).

## Historia
Como titular, quiero transferir dinero entre una cuenta en quetzales y otra en dólares para mover mi dinero con una tasa clara y fija.

## Reglas de negocio
### Aplicabilidad
R1. Aplica solo cuando la moneda del origen difiere de la del destino y ambas son `quetzal` o `usd`. Si alguna es otra, `UNSUPPORTED_CURRENCY`. _(INV-3)_
R2. La tasa es fija: 8 quetzales por 1 dólar, en una sola constante del backend. El request no puede enviar tasa; si la envía, se ignora. _(INV-4)_
### Conversión
R3. `usd` → `quetzal`: el destino recibe monto × 8. `quetzal` → `usd`: el destino recibe monto ÷ 8, redondeado a 2 decimales con mitad hacia arriba. El cálculo se hace en centavos enteros. _(INV-4)_
R4. La validación de saldo (R6 de SPEC-001) y del máximo por operación (R5) se hace sobre el monto en la **moneda del origen**. _(INV-1)_
### Registro
R5. La transferencia guarda `rate = 8`, `sourceCurrency`, `destinationCurrency`, `amount` (moneda origen) y `destinationAmount` (moneda destino). La transacción de débito usa la moneda y el monto del origen; la de crédito, los del destino.
### Atomicidad e idempotencia
R6. La operación es atómica: cinco documentos o ninguno. _(INV-2)_
R7. Es idempotente por `transferId`: un reintento no vuelve a convertir ni a mover saldos. _(INV-2)_

## Fuera de alcance
Otras monedas, tasas variables o cotizaciones con vigencia, comisiones por cambio, cuenta de contrapartida cambiaria.

## Referencias
Frontend: `SPEC-007-transferencias.md` (R2, R10, R11). ADR: 001, 002, 003, 004.
