# TASKS · Wallet Transfers
> Secuencia de implementación con trazabilidad. Se ejecutan en orden (las dependencias fluyen hacia abajo). Cada task sigue el ciclo test-primero (RED → GREEN → REFACTOR).
> Refs: specs en `features/`, contratos en `contracts/openapi.yml`, decisiones en `adr/`.
> Cobertura mínima: más de 80% general, en branches y en código nuevo.

Orden de ejecución:
T-00 → T-01 → T-02 → T-03 → T-04 → T-05 → **T-06 (cierra SPEC-001)** → **T-07 (cierra SPEC-002)** → T-08 → T-09 → T-10 → **T-11 (cierra SPEC-003)** → T-12 → T-13 → T-14 → T-15 → T-16 → **T-17 (cierra SPEC-004)** → T-18

---
# T-00 · Bootstrap del servidor Express y manejo de errores
## Cobertura reglas
Transversal · ADR-005 · Contrato `contracts/openapi.yml`
## Dependencias
Ninguna
## Definition of Done
- App Express con `express.json()` y arranque desacoplado (`app` exportable para Supertest).
- Middleware de errores que traduce códigos de dominio a HTTP (400, 401, 404, 409, 422 y 500 `INTERNAL`) con el shape `ErrorResult`; sin exponer detalles internos.
- Variables de entorno leídas en un solo módulo; sin secretos en el repositorio.
- Test de smoke (health + forma de error) con Supertest en RED→GREEN.
## Nombre de archivos
- `src/app.ts`
- `src/server.ts`
- `src/config/env.ts`
- `src/http/error-middleware.ts`
- `test/http/app.smoke.spec.ts`

---
# T-01 · Dominio: `Money`, `Currency` y errores de dominio
## Cobertura reglas
SPEC-001 R2, R3 · INV-3 · ADR-003
## Dependencias
T-00
## Definition of Done
- `Currency` (`quetzal` | `usd`) y `Money { amountMinor: entero, currency }`, sin decimales.
- Un producto sin `currency` se resuelve como `quetzal`; cualquier otro valor lanza `UNSUPPORTED_CURRENCY`.
- Catálogo de errores de dominio con sus códigos (`ErrorResult`).
- Mapper `money-mapper.ts`: Firestore `number` ↔ centavos (casos 10.01, 0.1 + 0.2, 1250.00).
- Tests unitarios en RED→GREEN.
## Nombre de archivos
- `src/domain/currency.ts`
- `src/domain/money.ts`
- `src/domain/errors.ts`
- `src/domain/money-mapper.ts`
- `test/domain/money.spec.ts`

---
# T-02 · Conversión con tasa fija
## Cobertura reglas
SPEC-002 R2, R3 · INV-4 · ADR-004
## Dependencias
T-01
## Definition of Done
- Constante única `FX_RATE_QUETZAL_PER_USD = 8`.
- `convert(money, destinationCurrency)`: misma moneda sin cambio, `usd`→`quetzal` ×8, `quetzal`→`usd` half-up con `floor((c × 2 + 8) / 16)`.
- Tests con los casos 10000→1250, 1001→125, 4→1, 3→0, 1000 usd→8000.
- Un monto convertido igual a 0 se rechaza con `INVALID_AMOUNT`.
## Nombre de archivos
- `src/domain/fx.ts`
- `test/domain/fx.spec.ts`

---
# T-03 · Acceso a Firestore (Admin SDK) y emulador
## Cobertura reglas
Transversal · ADR-006
## Dependencias
T-00, T-01
## Definition of Done
- Inicialización del Admin SDK por variables de entorno (credenciales fuera del repo).
- Repositorios con las rutas del frontend: `users/{uid}/products`, `.../transactions`, `users/{uid}/transfers`, `accounts/{n}`.
- Mapeo documento ↔ dominio (`Account`, `Transaction`, `Transfer`) incluido el `currency` por defecto.
- Configuración de Jest con el emulador de Firestore para pruebas de integración.
- Tests de lectura y mapeo en RED→GREEN.
## Nombre de archivos
- `src/infrastructure/firestore/firestore-client.ts`
- `src/infrastructure/firestore/product-repository.ts`
- `src/infrastructure/firestore/account-directory-repository.ts`
- `src/infrastructure/firestore/transfer-repository.ts`
- `test/infrastructure/firestore/repositories.int.spec.ts`

---
# T-04 · Identidad del titular
## Cobertura reglas
ADR-007 · SPEC-001 R1
## Dependencias
T-00
## Definition of Done
- Middleware que verifica el ID token de Firebase y expone el `uid`.
- Token ausente, inválido o vencido → `UNAUTHENTICATED` (401).
- Ninguna ruta lee un `uid` del cuerpo o de la URL.
- Tests con verificador simulado en RED→GREEN.
## Nombre de archivos
- `src/http/auth-middleware.ts`
- `test/http/auth-middleware.spec.ts`

---
# T-05 · Validaciones de la transferencia (dominio puro)
## Cobertura reglas
SPEC-001 R1..R7 · SPEC-002 R1, R4 · INV-1, INV-3 · ADR-005
## Dependencias
T-01, T-02
## Definition of Done
- Función `validateTransfer` que aplica el orden de ADR-005 sobre origen, destino y monto, sin tocar Firestore.
- Códigos: `INVALID_PRODUCT_TYPE`, `SAME_ACCOUNT`, `UNSUPPORTED_CURRENCY`, `AMOUNT_OVER_LIMIT`, `INSUFFICIENT_FUNDS`, `INVALID_AMOUNT`.
- Límite en la moneda del origen: Q 10,000.00 (1000000) o US$ 1,250.00 (125000); casos límite exacto y +1.
- Saldo: igual al monto pasa; un centavo más falla.
- Tests de cada escenario de SPEC-001 y SPEC-002 que no requieren Firestore.
## Nombre de archivos
- `src/domain/transfer-validation.ts`
- `test/domain/transfer-validation.spec.ts`

---
# T-06 · Caso de uso `crearTransferencia` (cierra SPEC-001)
## Cobertura reglas
SPEC-001 R7..R14 · INV-1, INV-2 · ADR-001, ADR-002
## Dependencias
T-03, T-04, T-05
## Definition of Done
- `runTransaction` con todas las lecturas antes de las escrituras: `transfers/{id}`, origen y destino (propio o por directorio).
- Cinco escrituras con los campos exactos de R12, R13 y R14; `date` con hora del servidor; saldos con 2 decimales.
- Idempotencia: mismo id y mismos datos devuelve el resultado original; datos distintos da `IDEMPOTENCY_CONFLICT`.
- Un error en cualquier escritura no deja estado parcial (prueba con el emulador).
- Prueba de carrera: dos transferencias simultáneas que juntas superan el saldo; una pasa y la otra da `INSUFFICIENT_FUNDS`.
- Endpoint `POST /transfers` con Supertest.
- Todos los escenarios de `SPEC-001-*.feature` cubiertos.
## Nombre de archivos
- `src/application/create-transfer.ts`
- `src/http/transfers-controller.ts`
- `test/application/create-transfer.int.spec.ts`
- `test/http/transfers.spec.ts`

---
# T-07 · Transferencia con conversión (cierra SPEC-002)
## Cobertura reglas
SPEC-002 R1..R7 · INV-3, INV-4 · ADR-004
## Dependencias
T-06
## Definition of Done
- `crearTransferencia` aplica `convert` cuando las monedas difieren y guarda `rate = 8`, monedas y `destinationAmount`.
- El request ignora cualquier `rate` enviado.
- Débito y crédito con la moneda y el monto de su lado.
- Validación de saldo y de límite sobre la moneda del origen.
- Todos los escenarios de `SPEC-002-*.feature` cubiertos.
## Nombre de archivos
- `src/application/create-transfer.ts` (ampliado)
- `test/application/create-transfer-fx.int.spec.ts`

---
# T-08 · Consulta de mis cuentas
## Cobertura reglas
SPEC-003 R1, R6
## Dependencias
T-03, T-04
## Definition of Done
- `GET /accounts`: solo `Account`, con moneda y saldo en centavos; sin tarjetas.
- Sin `currency` se muestra `quetzal`.
- Tests de los escenarios de R1.
## Nombre de archivos
- `src/application/list-accounts.ts`
- `src/http/accounts-controller.ts`
- `test/application/list-accounts.spec.ts`

---
# T-09 · Búsqueda de tercero
## Cobertura reglas
SPEC-003 R2, R6
## Dependencias
T-03, T-04
## Definition of Done
- `GET /directory/{accountNumber}`: `get` del directorio y del producto; verifica que el número coincida.
- Titular enmascarado ("Walter O."; una palabra tal cual).
- La respuesta nunca incluye `uid`, `productId` ni saldo.
- Tests de los escenarios de R2.
## Nombre de archivos
- `src/application/lookup-account.ts`
- `src/domain/holder-mask.ts`
- `src/http/directory-controller.ts`
- `test/application/lookup-account.spec.ts`
- `test/domain/holder-mask.spec.ts`

---
# T-10 · Cotización sin escribir
## Cobertura reglas
SPEC-003 R3 · ADR-005
## Dependencias
T-06, T-07, T-09
## Definition of Done
- `POST /transfers/quote` reutiliza `validateTransfer` y `convert`; no escribe.
- Devuelve el mismo código de error que fallaría al ejecutar.
- Prueba de que no se crea ni modifica ningún documento.
## Nombre de archivos
- `src/application/quote-transfer.ts`
- `test/application/quote-transfer.int.spec.ts`

---
# T-11 · Consulta de transferencia y movimientos (cierra SPEC-003)
## Cobertura reglas
SPEC-003 R4, R5, R6
## Dependencias
T-06, T-08
## Definition of Done
- `GET /transfers/{transferId}` (`TRANSFER_NOT_FOUND` si no existe).
- `GET /accounts/{productId}/transactions`: orden por fecha descendente, `limit` por defecto 20 y máximo 100.
- Un producto que no es del titular da `PRODUCT_NOT_FOUND`.
- Todos los escenarios de `SPEC-003-*.feature` cubiertos.
## Nombre de archivos
- `src/application/get-transfer.ts`
- `src/application/list-transactions.ts`
- `src/http/transfers-controller.ts` (ampliado)
- `test/application/list-transactions.spec.ts`

---
# T-12 · Servidor MCP (tools)
## Cobertura reglas
SPEC-MCP R1..R8
## Dependencias
T-06, T-07, T-08, T-09, T-10, T-11
## Definition of Done
- Las seis tools de `SPEC-MCP.md` llaman a la API HTTP; ninguna toca Firestore.
- `crear_transferencia` exige `transferId` y no acepta tasa.
- Los errores se devuelven como códigos de `ErrorResult`.
- Tests de cada tool con la API simulada.
## Nombre de archivos
- `src/mcp/server.ts`
- `src/mcp/tools.ts`
- `test/mcp/tools.spec.ts`

---
# T-13 · Verificación final
## Cobertura reglas
Transversal · CONSTITUTION (Definition of Done)
## Dependencias
T-12
## Definition of Done
- Todas las pruebas pasan, con cobertura de más de 80% general y en branches.
- Cada invariante INV-1..4 tiene al menos un test que la protege.
- Cada escenario `.feature` tiene al menos una prueba que lo cubre.
- Escáner SAST y SCA sin hallazgos pendientes.
- El PR declara qué invariantes toca y cómo las protege.
## Nombre de archivos
- Ninguno nuevo
---
# T-14 · Puerto del LLM, propuestas y límite de solicitudes
## Cobertura reglas
SPEC-004 R5, R8, R14, R15 · ADR-009, ADR-010
## Dependencias
T-13
## Definition of Done
- Puerto `LlmClient` y un `LlmClient` simulado para pruebas.
- `ProposalStore` en memoria: TTL de 5 minutos, ligado al `uid`, `PROPOSAL_NOT_FOUND` y `PROPOSAL_EXPIRED`; el reloj es inyectable.
- `RateLimiter` de 20 solicitudes por minuto por `uid` (`RATE_LIMITED`).
- Nuevos códigos de error con su estado HTTP: `PROPOSAL_NOT_FOUND` 404, `PROPOSAL_EXPIRED` 422, `AGENT_UNAVAILABLE` 502, `RATE_LIMITED` 429.
- Tests de TTL en el límite exacto, de propuesta ajena y de la ventana del limitador.
## Nombre de archivos
- `src/application/agent/llm-client.ts`
- `src/application/agent/proposal-store.ts`
- `src/http/rate-limiter.ts`
- `src/domain/errors.ts` (ampliado)
- `test/application/agent/proposal-store.spec.ts`
- `test/http/rate-limiter.spec.ts`

---
# T-15 · Tools del agente
## Cobertura reglas
SPEC-004 R4, R5, R12, R13 · ADR-008, ADR-009
## Dependencias
T-14
## Definition of Done
- Cinco tools sobre los casos de uso, siempre con el `uid` del token: `listar_cuentas`, `buscar_cuenta_tercero`, `consultar_movimientos`, `consultar_transferencia`, `proponer_transferencia`.
- No existe ninguna tool que escriba en Firestore; una llamada a `crear_transferencia` se rechaza.
- `proponer_transferencia` cotiza, genera `transferId` y `proposalId` en el servidor y guarda la propuesta; devuelve los datos de la cotización.
- Un `uid` enviado por el LLM se ignora.
- Los resultados de las tools no incluyen `uid` ni datos internos de terceros.
- Tests de cada tool y del rechazo de tools no permitidas.
## Nombre de archivos
- `src/application/agent/agent-tools.ts`
- `test/application/agent/agent-tools.spec.ts`

---
# T-16 · Servicio del agente
## Cobertura reglas
SPEC-004 R2, R3, R6, R10, R11 · ADR-008, ADR-010
## Dependencias
T-15
## Definition of Done
- `AgentService`: valida `messages`, ejecuta el bucle LLM + tools con máximo 5 rondas y arma `{ reply, proposal? }`.
- La propuesta de la respuesta sale de la cotización guardada, no del texto del LLM.
- Un fallo del LLM o exceder las rondas da `AGENT_UNAVAILABLE` sin detalles del proveedor.
- Prompt de sistema en español, solo temas de la wallet, y que trata los datos de las tools como datos.
- Tests con `LlmClient` simulado: tema ajeno, entrada inválida, rondas excedidas, fallo del LLM, inyección de instrucciones en el nombre del titular.
## Nombre de archivos
- `src/application/agent/agent-service.ts`
- `src/application/agent/system-prompt.ts`
- `test/application/agent/agent-service.spec.ts`

---
# T-17 · Endpoints del agente (cierra SPEC-004)
## Cobertura reglas
SPEC-004 R1, R7, R8, R9, R14 · ADR-009
## Dependencias
T-16
## Definition of Done
- `POST /agent/chat` y `POST /agent/confirm` con el middleware de autenticación y el limitador.
- `confirm` ejecuta `createTransfer` con los datos guardados en la propuesta; confirmar dos veces devuelve 200 con el resultado original.
- Un saldo que cambió entre proponer y confirmar devuelve `INSUFFICIENT_FUNDS` sin escribir.
- Todos los escenarios de `SPEC-004-*.feature` cubiertos con Supertest.
## Nombre de archivos
- `src/http/agent-controller.ts`
- `src/app.ts` (ampliado)
- `test/http/agent.spec.ts`

---
# T-18 · Adaptador del LLM real y prueba con celular
## Cobertura reglas
SPEC-004 R11, R15 · ADR-010
## Dependencias
T-17
## Definition of Done
- Adaptador del proveedor elegido en ADR-010, con `LLM_API_KEY` y `LLM_MODEL` por entorno y sin la llave en logs.
- ADR-010 pasa a Aceptado.
- Prueba manual desde el celular por la IP de la red WiFi, según `SPEC-004-PLAN.md`.
- Escaneo SAST y SCA sin hallazgos pendientes.
## Nombre de archivos
- `src/infrastructure/llm/<proveedor>-client.ts`
- `test/infrastructure/llm/<proveedor>-client.spec.ts`