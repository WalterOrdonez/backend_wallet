# ADR-009 · Toda transferencia del agente exige confirmación humana fuera del LLM
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-2, INV-4
- **Specs:** SPEC-004 (R4, R5, R7, R8, R12)

## Contexto
Un LLM puede equivocarse o ser manipulado con texto malicioso (por ejemplo, un nombre de titular con instrucciones). Si decide por sí solo llamar a `crear_transferencia`, mueve dinero sin que el usuario lo haya aprobado.

## Decisión
- El LLM **no tiene** la tool `crear_transferencia`. Tiene `proponer_transferencia`.
- `proponer_transferencia` valida y cotiza (SPEC-003 R3) y guarda una **propuesta** en memoria: `proposalId`, `transferId`, `uid`, origen, destino, monto y expiración (5 minutos). No escribe en Firestore.
- La respuesta del chat incluye la propuesta. La app muestra el resumen con botones **Confirmar** y **Cancelar**.
- `POST /agent/confirm { proposalId }` ejecuta la transferencia con los datos guardados en la propuesta. Los montos y cuentas nunca se toman de texto del LLM después de la propuesta.
- El `transferId` lo genera el servidor al proponer. Confirmar dos veces es seguro por idempotencia (ADR-002).
- Cancelar es descartar la propuesta en la app; expira sola.
- Las propuestas viven en memoria del proceso. Si el servidor reinicia, se pierden y el usuario vuelve a pedir la transferencia.

## Consecuencias
- (+) El dinero solo se mueve con una acción explícita del usuario en la app.
- (+) Resistente a inyección de instrucciones: el LLM no puede ejecutar.
- (−) Un paso más para el usuario.
- (−) Con varias instancias del servidor, las propuestas en memoria no se comparten. Aceptable para el prototipo; luego pasarían a Firestore o Redis.
