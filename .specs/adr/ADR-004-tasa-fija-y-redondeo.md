# ADR-004 · Tasa fija de 8 y redondeo half-up
- **Estado:** Aceptado
- **Invariante:** INV-3, INV-4
- **Specs:** SPEC-002 (R2, R3), SPEC-001 (R5)

## Contexto
La constitución fija la conversión en Q 8.00 por US$ 1.00. No hay cotización con vigencia:
la tasa es una constante, igual a la del frontend (SPEC-007 R2) y a las reglas de Firestore.

## Decisión
- La tasa vive en **una sola constante** (`FX_RATE_QUETZAL_PER_USD = 8`). Ningún request
  puede enviar otra tasa; si la envía, se ignora.
- Conversión en centavos enteros:
  - `usd` → `quetzal`: `destCents = srcCents × 8` (exacto).
  - `quetzal` → `usd`: `destCents = roundHalfUp(srcCents / 8)`.
- Redondeo half-up con aritmética entera: `floor((srcCents × 2 + 8) / 16)`.
- Misma moneda: `destCents = srcCents`, la tasa guardada es `1`.
- Cada transferencia con conversión guarda `rate = 8`.
- Se acepta que el redondeo cree o destruya fracciones de centavo. No hay cuenta de
  contrapartida (el frontend tampoco la usa).

## Ejemplos
| Origen | Destino | Cálculo |
|---|---|---|
| Q 100.00 | usd | 10000 / 8 = 1250 → US$ 12.50 |
| Q 10.01 | usd | 1001 / 8 = 125.125 → 125 → US$ 1.25 |
| US$ 10.00 | quetzal | 1000 × 8 = 8000 → Q 80.00 |

## Consecuencias
- (+) Resultado determinista e idéntico al del frontend y de las reglas.
- (−) Cambiar la tasa exige actualizar backend, frontend y `firestore.rules` a la vez.
