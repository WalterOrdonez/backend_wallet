# Aclaración de escenarios · SPEC-003 · Consultas
> Documento de aclaración. Cada escenario referencia la regla de negocio (Rn) de la spec.
> Contexto: titular con cuentas "A" (quetzal, 100000 centavos), "D" (usd, 5000 centavos), una tarjeta "T" y una cuenta "B" sin campo currency. La cuenta "9999" es de otro usuario, titular "Walter Ordóñez", en quetzales.

Escenario: Listar mis cuentas sin tarjetas (R1)
    Cuando consulto mis cuentas
    Entonces veo "A", "B" y "D"
    Y no veo la tarjeta "T"

Escenario: Una cuenta sin moneda se muestra como quetzal (R1)
    Cuando consulto mis cuentas
    Entonces "B" tiene moneda "quetzal"

Escenario: Buscar un tercero devuelve el titular enmascarado (R2)
    Cuando busco la cuenta "9999"
    Entonces veo el titular "Walter O." y la moneda "quetzal"

Escenario: Titular de una sola palabra (R2)
    Dado que el titular de "8888" es "Walter"
    Cuando busco la cuenta "8888"
    Entonces veo el titular "Walter"

Escenario: La búsqueda de un tercero no expone datos internos (R2, R6)
    Cuando busco la cuenta "9999"
    Entonces la respuesta no contiene uid, productId ni saldo

Escenario: Cuenta de tercero inexistente (R2)
    Cuando busco la cuenta "0000"
    Entonces la respuesta tiene código "ACCOUNT_NOT_FOUND"

Escenario: El directorio apunta a algo que no es una cuenta con ese número (R2)
    Dado que "accounts/7777" apunta a un producto con otro número
    Cuando busco la cuenta "7777"
    Entonces la respuesta tiene código "ACCOUNT_NOT_FOUND"

Escenario: Cotizar una transferencia con conversión (R3)
    Cuando cotizo 10000 centavos de "A" a "D"
    Entonces veo destinationAmount 1250, rate 8 y las monedas "quetzal" y "usd"
    Y no se escribe ningún documento

Escenario: Cotizar a un tercero muestra su titular enmascarado (R3)
    Cuando cotizo 5000 centavos de "A" a la cuenta "9999"
    Entonces veo el titular "Walter O."

Escenario: Cotizar devuelve el mismo error que ejecutar (R3)
    Cuando cotizo 150000 centavos de "A" a "B"
    Entonces la respuesta tiene código "INSUFFICIENT_FUNDS"

Escenario: Consultar una transferencia existente (R4)
    Dado que existe la transferencia "T1" del titular
    Cuando consulto la transferencia "T1"
    Entonces veo su estado, montos, tasa, origen y destino

Escenario: Consultar una transferencia inexistente (R4)
    Cuando consulto la transferencia "NOPE"
    Entonces la respuesta tiene código "TRANSFER_NOT_FOUND"

Escenario: Resultado incierto resuelto con la consulta (R4)
    Dado que una solicitud con id "T1" se agotó después de enviar
    Cuando consulto la transferencia "T1"
    Entonces sé si se aplicó o no

Escenario: Movimientos ordenados por fecha descendente (R5)
    Dado que "A" tiene 3 movimientos
    Cuando consulto los movimientos de "A"
    Entonces los veo del más reciente al más antiguo

Escenario: Paginación de movimientos (R5)
    Dado que "A" tiene 30 movimientos
    Cuando consulto los movimientos de "A" sin indicar límite
    Entonces recibo 20
    Cuando pido un límite de 500
    Entonces recibo como máximo 100

Escenario: Los movimientos de una transferencia traen su transferId (R5)
    Cuando consulto los movimientos de "A" tras transferir
    Entonces el movimiento de la transferencia tiene transferId y título "Transferencia enviada"

Escenario: No puedo consultar movimientos de una cuenta ajena (R6)
    Cuando consulto los movimientos de un producto que no es mío
    Entonces la respuesta tiene código "PRODUCT_NOT_FOUND"

Escenario: Las consultas no escriben (R6)
    Cuando ejecuto cualquier consulta
    Entonces no se crea ni se modifica ningún documento
