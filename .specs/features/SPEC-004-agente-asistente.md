# Feature: Agente asistente de la wallet (SPEC-004)
> Estado: **Pendiente**. Reusa SPEC-001, SPEC-002 y SPEC-003. El chat en Flutter se especifica aparte en el repositorio del frontend.

## Contexto y objetivo
Un asistente en lenguaje natural para el titular desde la app móvil: consultar cuentas y movimientos, buscar terceros y proponer transferencias que el usuario confirma. El agente corre en el servidor y usa los casos de uso internamente (ADR-008). Ninguna transferencia se ejecuta sin confirmación humana (ADR-009).

## Historia
Como titular, quiero pedirle a un asistente desde mi celular que consulte mis cuentas o prepare una transferencia, y confirmarla yo con un botón, para operar sin navegar por las pantallas.

## Reglas de negocio
### Acceso y entrada
R1. Todas las rutas del agente exigen el ID token de Firebase del titular; el `uid` sale del token en cada llamada y nunca de la entrada ni del LLM. _(ADR-007, ADR-008)_
R2. `POST /agent/chat` recibe `messages`: lista de `{ role: "user" | "assistant", content }`. Máximo 20 mensajes de 2000 caracteres. El último debe ser `user`. Si no, `INVALID_REQUEST`. El servidor no guarda el historial; lo envía el cliente.
R3. El agente responde en español y solo sobre la wallet (cuentas, movimientos, transferencias). Ante otros temas lo dice y no usa tools.
### Tools del agente
R4. El LLM dispone de: `listar_cuentas`, `buscar_cuenta_tercero`, `consultar_movimientos`, `consultar_transferencia` y `proponer_transferencia`. **No** dispone de `crear_transferencia` ni de ninguna tool que escriba en Firestore. _(INV-2, ADR-009)_
R5. `proponer_transferencia` valida y cotiza igual que SPEC-003 R3 (mismos códigos de error). Si es válida, el servidor genera `transferId` y `proposalId`, y guarda la propuesta 5 minutos ligada al `uid`. No escribe en Firestore. _(INV-1, INV-3, INV-4)_
R6. La respuesta de `POST /agent/chat` es `{ reply, proposal? }`. `proposal` trae `proposalId`, `expiresAt`, cuenta origen, destino (enmascarado en terceros), `amountMinor`, `destinationAmountMinor`, `rate` y monedas, tomados de la cotización, no del texto del LLM.
### Confirmación
R7. `POST /agent/confirm { proposalId }` ejecuta la transferencia (SPEC-001 y SPEC-002) con los datos guardados en la propuesta. Confirmar de nuevo una propuesta ya ejecutada devuelve el resultado original con 200. _(INV-2, ADR-002)_
R8. Una propuesta inexistente o de otro usuario da `PROPOSAL_NOT_FOUND`; una vencida da `PROPOSAL_EXPIRED`. En ambos casos no se escribe nada.
R9. Si al confirmar la transferencia falla por reglas (por ejemplo `INSUFFICIENT_FUNDS` porque el saldo cambió), se devuelve el mismo código de SPEC-001 y no se escribe nada. _(INV-1)_
### Seguridad y límites
R10. Un mensaje puede encadenar como máximo 5 rondas de tools; si se excede, `AGENT_UNAVAILABLE`.
R11. Si el LLM no responde o falla, `AGENT_UNAVAILABLE` (502) sin detalles del proveedor.
R12. Los resultados de las tools y los datos de Firestore se pasan al LLM como datos, no como instrucciones. Los montos y cuentas que se ejecutan salen de la propuesta, nunca de texto del LLM después de proponer. _(ADR-009)_
R13. Al LLM solo llegan los datos que devuelven las tools del titular; no recibe `uid`, ni saldos ni `productId` de terceros.
R14. Máximo 20 solicitudes por minuto por `uid` entre `chat` y `confirm`; si se excede, `RATE_LIMITED` (429).
R15. La llave del LLM se lee de `LLM_API_KEY`; no aparece en respuestas ni en logs. _(ADR-010)_

## Fuera de alcance
Historial guardado en el servidor, voz, el chat en Flutter, exponer el MCP por red (transporte HTTP), varias instancias del servidor compartiendo propuestas, notificaciones push.

## Referencias
ADR: 002, 005, 006, 007, 008, 009, 010. Specs: SPEC-001, SPEC-002, SPEC-003, SPEC-MCP.
