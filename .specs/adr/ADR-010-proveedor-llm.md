# ADR-010 · Proveedor del LLM detrás de un puerto
- **Estado:** Propuesto (pendiente: elegir proveedor)
- **Invariante:** —
- **Specs:** SPEC-004 (R10, R11, R15)

## Contexto
El agente necesita un LLM con llamadas a funciones (tool calling). Aún no se eligió proveedor.

## Decisión propuesta
- Definir el puerto `LlmClient`: recibe mensajes y definiciones de tools, y devuelve texto o llamadas a tools.
- El resto del agente depende solo del puerto. Las pruebas usan un `LlmClient` simulado.
- La llave va en `LLM_API_KEY` y el modelo en `LLM_MODEL`. Nunca en el repositorio, en respuestas ni en logs.
- Proveedor a elegir entre Claude (Anthropic), Gemini (Google) y OpenAI. Los tres soportan tool calling.

## Consecuencias
- (+) Cambiar de proveedor es escribir un adaptador, sin tocar el agente.
- (−) Hasta decidir, solo existe el adaptador simulado.
