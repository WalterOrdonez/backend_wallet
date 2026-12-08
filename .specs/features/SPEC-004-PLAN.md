# Plan · SPEC-004 · Agente asistente

## Contrato (API)
Definido en [`../contracts/openapi.yml`](../contracts/openapi.yml):
- `POST /agent/chat` → `AgentChatRequest` / `AgentChatResponse`
- `POST /agent/confirm` → `AgentConfirmRequest` / `TransferResult`
- Errores → `ErrorResult`

## Flujo
```
Flutter (celular)                      Backend                                  LLM
1. Mensaje + ID token  ───────────►  auth (uid)                      (R1)
                                     valida messages                 (R2)
                                     rate limit por uid              (R14)
                                     bucle (máx. 5 rondas)           (R10)   ──► complete(messages, tools)
                                       tool call → caso de uso con uid del token (R4)
                                       proponer_transferencia → cotiza + guarda propuesta (R5)
                                     ◄── texto final
2. { reply, proposal? }  ◄─────────  proposal sale de la cotización  (R6)
3. Usuario toca "Confirmar"
   POST /agent/confirm ───────────►  propuesta por uid, vigente      (R8)
                                     createTransfer(transferId)      (R7, SPEC-001/002)
4. TransferResult        ◄─────────
```

## Piezas
| Pieza | Responsabilidad |
|---|---|
| `LlmClient` (puerto) | `complete(messages, tools)` → texto o llamadas a tools (ADR-010) |
| `AgentService` | Bucle LLM + tools, límite de rondas, mapeo de errores (R10, R11) |
| `AgentTools` | Las 5 tools del agente sobre los casos de uso, siempre con el `uid` del token (R4, R13) |
| `ProposalStore` | Propuestas en memoria con TTL de 5 minutos, ligadas al `uid` (ADR-009) |
| `RateLimiter` | 20 solicitudes por minuto por `uid` (R14) |
| Controladores | `POST /agent/chat`, `POST /agent/confirm` |

## Archivos previstos
- `src/application/agent/llm-client.ts`, `agent-service.ts`, `agent-tools.ts`, `proposal-store.ts`
- `src/http/agent-controller.ts`, `src/http/rate-limiter.ts`
- `test/application/agent/*.spec.ts`, `test/http/agent.spec.ts`
- El adaptador del proveedor real se escribe cuando se decida ADR-010.

## Probar con el celular físico en la red WiFi
1. Averiguar la IP de la PC: `ipconfig` (IPv4 del adaptador WiFi, ej. `192.168.1.25`).
2. El servidor ya escucha en todas las interfaces. Abrir el puerto en el firewall de Windows (una vez, PowerShell como administrador):
   `New-NetFirewallRule -DisplayName "Wallet API 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private`
3. PC y celular en la misma red WiFi, y la red de Windows marcada como **Privada**.
4. Verificar desde el navegador del celular: `http://192.168.1.25:3000/health`.
5. En Flutter, usar `http://192.168.1.25:3000` como URL base. En Android, el HTTP sin cifrar requiere `android:usesCleartextTraffic="true"` solo en el manifiesto de desarrollo.
6. Esto es solo para pruebas en red local. Para uso real hay que servir por HTTPS.

## Errores (mapeo regla → código)
| Regla | Condición | Código | HTTP |
|---|---|---|---|
| R1 | Token ausente o inválido | `UNAUTHENTICATED` | 401 |
| R2 | `messages` inválido | `INVALID_REQUEST` | 400 |
| R5 | Igual que SPEC-003 R3 | ver SPEC-001-PLAN | 422 |
| R8 | Propuesta inexistente o ajena | `PROPOSAL_NOT_FOUND` | 404 |
| R8 | Propuesta vencida | `PROPOSAL_EXPIRED` | 422 |
| R9 | Igual que SPEC-001 | ver SPEC-001-PLAN | 422 |
| R10, R11 | Rondas excedidas o fallo del LLM | `AGENT_UNAVAILABLE` | 502 |
| R14 | Demasiadas solicitudes | `RATE_LIMITED` | 429 |
| — | Error no clasificado | `INTERNAL` | 500 |

## Decisiones técnicas (ADR)
| Decisión | ADR | Regla |
|---|---|---|
| Agente en el servidor con tools internas | [ADR-008](../adr/ADR-008-agente-en-el-servidor.md) | R1, R4, R13 |
| Confirmación humana de transferencias | [ADR-009](../adr/ADR-009-confirmacion-humana-de-transferencias.md) | R4–R9, R12 |
| Proveedor del LLM detrás de un puerto | [ADR-010](../adr/ADR-010-proveedor-llm.md) | R10, R11, R15 |
| Idempotencia por id de transferencia | [ADR-002](../adr/ADR-002-idempotencia-id-de-transferencia.md) | R7 |
| Identidad del titular | [ADR-007](../adr/ADR-007-identidad-del-titular.md) | R1 |
