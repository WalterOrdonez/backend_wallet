# CONSTITUTION.md

> Proyecto: **Wallet Transfers** · Versión: **3.0.0** · Metodología: **Spec-Driven Development**

---

## Stack permitido

- **Backend:** NodeJS, TypeScript (`strict: true`)
- **API:** Express (un controlador por caso de uso; handlers finos, dominio puro testeable)
- **Datos:** Firebase Firestore (Firebase Admin SDK; transacciones vía `runTransaction`). Es la misma base que usa el frontend.
- **Testing:** Jest (unit/integración), Supertest (HTTP), emulador de Firebase para pruebas contra Firestore
- **Frontend:** Flutter (proyecto `walter.ordonez.garcia-project`), Dart

---

## Principios no negociables (invariantes críticas)

- **INV-1 · Billetera sin negativos.** Una billetera jamás queda en negativo. Si
  no hay saldo disponible suficiente, la transferencia se rechaza con `INSUFFICIENT_FUNDS`.

- **INV-2 · La transferencia atomica.** Nunca quedan trasacciones incompletas. Si algo
  falla, se revierte la operación, para dejar en estado inicial. En Firestore, el saldo
  origen, el saldo destino, la transferencia y sus transacciones se escriben en una sola
  `runTransaction`, o no se escribe nada.

- **INV-3 · Solo se aceptan dos monedas: `quetzal` y `usd`.** Se escriben exactamente así,
  en minúsculas, igual que el campo `currency` del frontend. Cualquier otra cosa (símbolos,
  nombres, otros códigos) se rechaza con `UNSUPPORTED_CURRENCY`.

- **INV-4 · La conversión usa una tasa fija de 8 quetzales por 1 dólar.** La tasa vive en
  una sola constante del backend y cada transferencia guarda la tasa usada. Si el origen y
  el destino tienen la misma moneda, no hay conversión. Si son distintas, `usd` a `quetzal`
  es monto × 8 y `quetzal` a `usd` es monto ÷ 8, redondeado a 2 decimales (mitad hacia
  arriba). Nunca se usa otra tasa.

---

## Definición de terminado (Definition of Done)

Una feature está terminada **solo si cumple TODO lo siguiente**:

1. Existe una **spec** aprobada (Given/When/Then) antes del código.
2. Se aplicó **test primero**: el test se escribió y falló (RED) antes de la
   implementación (GREEN → REFACTOR). El PR lo evidencia.
3. Todas las specs de la feature están cubiertas por **tests verdes** en Jest.
4. **Ninguna invariante (INV-1..4) quedó sin un test que la proteja.**
5. El PR declara qué invariantes toca y cómo las protege.
6. No se usa `float` para dinero, solo se usan las monedas `quetzal` y `usd`, sin estado parcial.
