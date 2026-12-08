# Aclaración de escenarios · SPEC-001 · Transferencia entre cuentas de la misma moneda
> Documento de aclaración. Cada escenario referencia la regla de negocio (Rn) de la spec.
> Contexto: titular con las cuentas "A" (quetzal, 100000 centavos), "B" (quetzal, 20000 centavos) y una tarjeta "T". La cuenta "9999" es de otro usuario, en quetzales, con 0 centavos.

Escenario: Transferencia entre mis cuentas en la misma moneda (R1, R8, R9, R11)
    Cuando transfiero 10000 centavos de "A" a "B"
    Entonces el saldo de "A" es 90000 centavos y el de "B" es 30000 centavos
    Y se crean "transfers/{id}", "{id}_debit" y "{id}_credit"
    Y la transferencia queda "approved" con tasa 1
    Y la referencia son los primeros 8 caracteres del id de la transferencia

Escenario: Transferencia a un tercero por número de cuenta (R1, R7, R9)
    Cuando transfiero 5000 centavos de "A" a la cuenta "9999"
    Entonces el saldo de "A" baja 5000 centavos y el de "9999" sube 5000 centavos
    Y la transferencia es de tipo "third_party"
    Y la transacción "{id}_credit" se escribe en el producto del tercero

Escenario: La transferencia entre mis cuentas es de tipo own (R12)
    Cuando transfiero 10000 centavos de "A" a "B"
    Entonces la transferencia guarda type "own" y destinationUid igual al uid del titular

Escenario: Las tarjetas no pueden ser origen ni destino (R1)
    Cuando solicito transferir 1000 centavos de "T" a "B"
    Entonces la transferencia es rechazada con código "INVALID_PRODUCT_TYPE"
    Y ningún saldo cambia

Escenario: El origen debe ser del titular (R1)
    Cuando solicito transferir desde un producto que no es mío
    Entonces la transferencia es rechazada con código "PRODUCT_NOT_FOUND"
    Y ningún saldo cambia

Escenario: Un producto sin moneda se trata como quetzal (R2)
    Dado que "B" no tiene el campo "currency"
    Cuando transfiero 10000 centavos de "A" a "B"
    Entonces la transferencia queda "approved" sin conversión

Escenario: Rechazo por moneda no soportada (R2)
    Dado que la cuenta destino tiene currency "eur"
    Cuando solicito transferir 1000 centavos de "A" a esa cuenta
    Entonces la transferencia es rechazada con código "UNSUPPORTED_CURRENCY"
    Y ningún saldo cambia

Escenario: Rechazo por monto cero, negativo o no entero (R3)
    Cuando solicito transferir 0, -5 o 10.5 centavos de "A" a "B"
    Entonces la transferencia es rechazada con código "INVALID_AMOUNT"
    Y ningún saldo cambia

Escenario: Rechazo cuando origen y destino son la misma cuenta (R4)
    Cuando solicito transferir 1000 centavos de "A" a "A"
    Entonces la transferencia es rechazada con código "SAME_ACCOUNT"

Escenario: Rechazo por monto mayor que el máximo por operación (R5)
    Dado que "A" tiene 5000000 centavos
    Cuando solicito transferir 1000001 centavos de "A" a "B"
    Entonces la transferencia es rechazada con código "AMOUNT_OVER_LIMIT"
    Y ningún saldo cambia

Escenario: Se acepta el monto exactamente igual al máximo (R5)
    Dado que "A" tiene 5000000 centavos
    Cuando solicito transferir 1000000 centavos de "A" a "B"
    Entonces la transferencia queda "approved"

Escenario: Rechazo por saldo insuficiente (R6)
    Cuando solicito transferir 150000 centavos de "A" a "B"
    Entonces la transferencia es rechazada con código "INSUFFICIENT_FUNDS"
    Y el saldo de "A" es 100000 centavos y el de "B" es 20000 centavos

Escenario: Se acepta transferir todo el saldo (R6)
    Cuando solicito transferir 100000 centavos de "A" a "B"
    Entonces el saldo de "A" es 0 centavos

Escenario: Dos transferencias simultáneas no dejan el saldo negativo (R6, R9)
    Dado que "A" tiene 100000 centavos
    Cuando se ejecutan a la vez dos transferencias de 80000 centavos desde "A"
    Entonces una queda "approved" y la otra es rechazada con "INSUFFICIENT_FUNDS"
    Y el saldo de "A" es 20000 centavos

Escenario: Cuenta de tercero inexistente (R7)
    Cuando solicito transferir 1000 centavos de "A" a la cuenta "0000"
    Entonces la transferencia es rechazada con código "ACCOUNT_NOT_FOUND"
    Y ningún saldo cambia

Escenario: El directorio apunta a un producto cuyo número no coincide (R7)
    Dado que "accounts/7777" apunta a un producto con otro número de cuenta
    Cuando solicito transferir 1000 centavos de "A" a la cuenta "7777"
    Entonces la transferencia es rechazada con código "ACCOUNT_NOT_FOUND"

Escenario: Un fallo a mitad de la escritura no deja estado parcial (R9)
    Dado que falla la escritura de la transacción "{id}_credit"
    Cuando solicito transferir 10000 centavos de "A" a "B"
    Entonces ningún saldo cambia
    Y no existe "transfers/{id}" ni ninguna de sus transacciones

Escenario: Reintento con el mismo id y los mismos datos no duplica (R10)
    Dado que ya ejecuté la transferencia "T1" de 10000 centavos de "A" a "B"
    Cuando vuelvo a enviar la transferencia "T1" con los mismos datos
    Entonces se devuelve el resultado original
    Y los saldos no cambian de nuevo
    Y existe una sola transferencia y una sola pareja de transacciones

Escenario: Mismo id con datos distintos (R10)
    Dado que ya ejecuté la transferencia "T1" de 10000 centavos
    Cuando envío "T1" con 20000 centavos
    Entonces la transferencia es rechazada con código "IDEMPOTENCY_CONFLICT"
    Y los saldos no cambian

Escenario: Los documentos escritos son los mismos que escribe la app (R12, R13, R14)
    Cuando transfiero 1050 centavos de "A" a "B"
    Entonces "transfers/{id}" tiene amount 10.5 y status "approved"
    Y su reference son los primeros 8 caracteres del id
    Y "{id}_debit" tiene type "debit" y title "Transferencia enviada"
    Y "{id}_credit" tiene type "credit" y title "Transferencia recibida"
    Y ambas transacciones tienen el campo transferId

Escenario: Error no clasificado no expone detalles (R11)
    Dado que Firestore devuelve un error inesperado
    Cuando solicito una transferencia
    Entonces la respuesta tiene código "INTERNAL"
    Y no contiene mensajes ni trazas de Firestore
