# ADR-003 · El dinero se calcula con enteros (centavos)
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-4
- **Specs:** SPEC-001 (R3), SPEC-002 (R3)

## Contexto
Con `double` se acumulan errores de redondeo y los saldos dejan de cuadrar. El frontend
guarda `balance` y `amount` como número decimal en Firestore (SPEC-007 R11) pero calcula en
centavos enteros. El backend debe leer y escribir lo mismo que el frontend.

## Decisión
- Toda operación de dominio usa **centavos enteros** (`amountMinor`) acompañados de su
  moneda (`quetzal` o `usd`). Ambas monedas tienen 2 decimales.
- Se prohíbe `number` decimal en la lógica de dominio. Se valida en el borde (handler) que
  `amountMinor` sea un entero seguro y mayor que cero.
- **Al leer** de Firestore: `amountMinor = Math.round(valor × 100)`.
- **Al escribir** en Firestore: `valor = amountMinor / 100` (número con 2 decimales), que es
  el formato que ya lee el frontend.
- Las comparaciones de saldo se hacen siempre en centavos.

## Consecuencias
- (+) Aritmética exacta en el backend y contrato explícito (`amountMinor`).
- (+) Compatible con los datos y las reglas de seguridad del frontend.
- (−) Firestore sigue guardando decimales; la conversión de ida y vuelta vive en un solo
  mapper (`money-mapper.ts`) y se prueba con montos como 10.01 y 0.1 + 0.2.
