# ADR-006 · El backend es el puente entre el MCP y Firestore
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-2, INV-3, INV-4
- **Specs:** SPEC-001, SPEC-002, SPEC-003, SPEC-MCP

## Contexto
El frontend Flutter escribe directo en Firestore y confía en `firestore.rules` para proteger
la integridad (ADR-016 del frontend). Este backend usa el **Admin SDK**, que **no pasa por
las reglas de seguridad**. Si no reaplica las mismas validaciones, un agente MCP podría
dejar saldos negativos o transferencias a medias.

## Decisión
- El backend expone la API HTTP (Express) que consume el servidor MCP. El MCP nunca toca
  Firestore directamente.
- **La estructura de datos del frontend manda.** El backend lee y escribe exactamente:
  ```
  users/{uid}/products/{productId}                   productType, balance, currency, accountNumber, holderName
  users/{uid}/products/{productId}/transactions/{id} date, title, amount, type, status, currency, transferId
  users/{uid}/transfers/{transferId}                 solo creación
  accounts/{accountNumber}                           uid, productId, holderName (solo lectura)
  ```
- El backend **reimplementa cada invariante de `firestore.rules`**: saldo no negativo, monto
  máximo, origen distinto de destino, conversión con tasa fija, cinco escrituras juntas,
  `transfers` y `transactions` solo de creación, título fijo y `transferId` presente.
- Los documentos escritos son idénticos a los que escribe el frontend (SPEC-007 R18 y R19)
  para que el historial y el dashboard los muestren sin cambios.
- El backend no escribe en `accounts/{n}` ni edita o borra transferencias o transacciones.
- Los cambios al modelo de datos se hacen primero en el frontend y luego aquí.

## Consecuencias
- (+) Una transferencia hecha por el MCP y una hecha desde la app son indistinguibles.
- (+) El backend puede validar más que las reglas (por ejemplo, el dueño del origen).
- (−) Las invariantes viven en dos lugares (reglas y backend); si cambian hay que
  actualizar ambos.
- (−) Las credenciales del Admin SDK dan acceso total: van en variables de entorno o en un
  gestor de secretos, nunca en el repositorio.
