# ADR-007 · Identidad del titular en las llamadas
- **Estado:** Propuesto (pendiente de confirmar con Walter)
- **Invariante:** INV-1
- **Specs:** SPEC-001 (R1), SPEC-003 (R1, R4, R5)

## Contexto
Cada operación actúa sobre las cuentas de un usuario (`users/{uid}`). Como el Admin SDK no
aplica reglas, el backend debe saber con certeza quién es el titular y no confiar en un
`uid` enviado en el cuerpo.

## Decisión propuesta
- El MCP envía el **ID token de Firebase Auth** del titular en `Authorization: Bearer`.
- El backend lo verifica con `verifyIdToken` y usa el `uid` resultante. Ninguna ruta acepta
  un `uid` en el cuerpo o en la URL.
- Solo el titular puede usar como origen sus propias cuentas.
- Token ausente, inválido o vencido → `UNAUTHENTICATED` (HTTP 401).

## Alternativas
- Una API key del MCP más un `uid` fijo por configuración: más simple, pero un solo
  usuario por despliegue.
- API key más `uid` en un header: el que tenga la key puede actuar como cualquier usuario.

## Consecuencias
- (+) El titular está probado por Firebase, igual que en el frontend (ADR-012).
- (−) El MCP debe obtener y renovar el ID token.
