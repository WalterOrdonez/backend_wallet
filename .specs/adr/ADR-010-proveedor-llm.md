# ADR-010 · Proveedor del LLM detrás de un puerto
- **Estado:** Aceptado
- **Invariante:** —
- **Specs:** SPEC-004 (R10, R11, R15)

## Contexto
El agente necesita un LLM con llamadas a funciones (tool calling). Aún no se eligió proveedor.

## Decisión
- Definir el puerto `LlmClient`: recibe mensajes y definiciones de tools, y devuelve texto o llamadas a tools.
- El resto del agente depende solo del puerto. Las pruebas usan un `LlmClient` simulado.
- La llave va en `LLM_API_KEY` y el modelo en `LLM_MODEL`. Nunca en el repositorio, en respuestas ni en logs.
- **Proveedor elegido: Claude (Anthropic)**, con tool calling. Alternativas descartadas: Gemini y OpenAI.

## Consecuencias
- (+) Cambiar de proveedor es escribir un adaptador, sin tocar el agente.
- (−) Hasta escribir el adaptador de Claude (T-18), solo existe el adaptador simulado.
