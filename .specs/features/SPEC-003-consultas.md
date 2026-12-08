# Feature: Consultas de cuentas, terceros, cotización y movimientos (SPEC-003)
> Estado: **Pendiente**. Operaciones de lectura que el MCP necesita antes y después de transferir. Equivalen a SPEC-002, SPEC-003 y SPEC-007 (R8, R9, R16) del frontend.

## Contexto y objetivo
Un agente necesita ver las cuentas del titular, validar a un tercero, previsualizar una transferencia y comprobar su resultado, sin escribir en Firestore.

## Historia
Como titular, quiero que un agente consulte mis cuentas y movimientos y valide una transferencia antes de ejecutarla, para decidir con información correcta.

## Reglas de negocio
### Mis cuentas
R1. Listar las cuentas del titular (`productType == Account`) con `productId`, número de cuenta, moneda (`quetzal` o `usd`; sin `currency` es `quetzal`) y saldo. Las tarjetas no se incluyen. _(INV-3)_
### Tercero
R2. Buscar una cuenta por número en `accounts/{número}`. Devuelve solo el titular enmascarado (primer nombre e inicial del último apellido, ej. "Walter O."; una sola palabra se muestra tal cual) y la moneda. Nunca devuelve `uid`, `productId` ni saldo. Si no existe, o el producto no es una cuenta con ese número, `ACCOUNT_NOT_FOUND` sin más detalle.
### Cotización
R3. Previsualizar una transferencia sin escribir: devuelve `amount`, `destinationAmount`, `rate`, monedas y el titular enmascarado del destino. Aplica las mismas validaciones que SPEC-001 y SPEC-002 y devuelve el mismo código de error que fallaría al ejecutar. _(INV-1, INV-4)_
### Transferencias y movimientos
R4. Consultar `users/{uid}/transfers/{transferId}` del titular. Si no existe, `TRANSFER_NOT_FOUND`. Sirve para saber el resultado cuando una solicitud quedó incierta (equivale a SPEC-007 R16).
R5. Listar los movimientos de una cuenta propia (`transactions`), ordenados por fecha descendente, con paginación (`limit` por defecto 20, máximo 100). Cada movimiento trae `title`, `amount`, `currency`, `type`, `status`, `date` y `transferId` si aplica.
R6. Solo se lee información del titular autenticado, salvo el dato mínimo del tercero de R2. No se listan productos ni transacciones de otros usuarios. Las consultas no escriben nada.

## Fuera de alcance
Notificaciones, bandeja de notificaciones, acciones rápidas, exportar comprobantes.

## Referencias
Frontend: `SPEC-002-dashboard-productos.md`, `SPEC-003-historial-transacciones.md`, `SPEC-007-transferencias.md`. ADR: 005, 006, 007.
