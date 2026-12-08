# ADR-008 · El agente corre en el servidor y usa las tools internamente
- **Estado:** Aceptado
- **Invariante:** INV-1, INV-2, INV-3, INV-4
- **Specs:** SPEC-004 (R1, R4, R12, R13, R15), SPEC-MCP

## Contexto
La app Flutter, en un dispositivo físico, necesita un asistente que opere la wallet. El MCP actual usa stdio y un `WALLET_ID_TOKEN` fijo, así que un celular no puede conectarse a él. Poner la llave del LLM en la app permitiría extraerla.

## Decisión
- El agente vive en este backend, en `POST /agent/chat`. La app solo envía el mensaje y el ID token de Firebase.
- El agente ejecuta las tools **llamando directamente a los casos de uso** (`listAccounts`, `lookupAccount`, `quoteTransfer`, etc.) con el `uid` del token. No pasa por el MCP ni por HTTP interno.
- El servidor MCP stdio sigue existiendo para clientes de escritorio (Kiro, Inspector). Las tools del agente y las del MCP comparten los mismos casos de uso.
- La llave del LLM vive solo en el servidor (variable de entorno).
- El LLM nunca recibe el `uid` ni lo decide: el `uid` sale del token en cada llamada.

## Consecuencias
- (+) El celular solo necesita HTTP al backend; sin MCP por red.
- (+) El token es por usuario y por petición, sin variable global.
- (+) La lógica del agente se prueba con un LLM simulado, sin red.
- (−) Dos superficies que mantener (tools del agente y tools MCP). Se mitiga reusando los casos de uso.
- (−) Si luego se quiere exponer el MCP por red, hará falta el transporte Streamable HTTP. Queda fuera de alcance.
