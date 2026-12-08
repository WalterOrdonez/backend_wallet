# Aclaración de escenarios · SPEC-002 · Transferencia con conversión de moneda
> Documento de aclaración. Cada escenario referencia la regla de negocio (Rn) de la spec.
> Contexto: tasa fija de Q 8.00 por US$ 1.00. Cuentas del titular: "A" (quetzal, 100000 centavos), "D" (usd, 5000 centavos).

Escenario: Transferencia de dólares a quetzales (R1, R3, R5, R6)
    Cuando transfiero 1000 centavos de "D" a "A"
    Entonces el saldo de "D" es 4000 centavos
    Y el saldo de "A" es 108000 centavos
    Y la transferencia guarda rate 8, sourceCurrency "usd" y destinationCurrency "quetzal"

Escenario: Transferencia de quetzales a dólares (R3)
    Cuando transfiero 10000 centavos de "A" a "D"
    Entonces el saldo de "A" es 90000 centavos
    Y el saldo de "D" es 6250 centavos

Escenario: La conversión se redondea a dos decimales con mitad hacia arriba (R3)
    Cuando transfiero 1001 centavos de "A" a "D"
    Entonces "D" recibe 125 centavos

Escenario: Redondeo exacto en la mitad (R3)
    Cuando transfiero 4 centavos de "A" a "D"
    Entonces "D" recibe 1 centavo

Escenario: Monto que se redondea a cero (R3)
    Cuando transfiero 3 centavos de "A" a "D"
    Entonces "D" recibe 0 centavos
    Y la transferencia es rechazada con código "INVALID_AMOUNT"
    Y ningún saldo cambia

Escenario: El request no puede cambiar la tasa (R2)
    Cuando envío una transferencia de "D" a "A" con una tasa de 10
    Entonces la transferencia usa la tasa 8
    Y "A" recibe 8 veces el monto

Escenario: Transferencia con conversión hacia un tercero (R1, R3)
    Dado que la cuenta "9999" de otro usuario está en quetzales
    Cuando transfiero 1000 centavos de "D" a la cuenta "9999"
    Entonces "9999" sube 8000 centavos
    Y la transferencia es de tipo "third_party"

Escenario: Rechazo cuando una moneda no está soportada (R1)
    Dado que la cuenta destino tiene currency "eur"
    Cuando solicito transferir 1000 centavos de "D" a esa cuenta
    Entonces la transferencia es rechazada con código "UNSUPPORTED_CURRENCY"
    Y ningún saldo cambia

Escenario: El saldo se valida en la moneda del origen (R4)
    Cuando solicito transferir 6000 centavos de "D" a "A"
    Entonces la transferencia es rechazada con código "INSUFFICIENT_FUNDS"
    Y ningún saldo cambia

Escenario: El máximo por operación se valida en la moneda del origen (R4)
    Dado que "D" tiene 1000000 centavos
    Cuando solicito transferir 125001 centavos de "D" a "A"
    Entonces la transferencia es rechazada con código "AMOUNT_OVER_LIMIT"

Escenario: Se acepta el máximo equivalente en dólares (R4)
    Dado que "D" tiene 1000000 centavos
    Cuando solicito transferir 125000 centavos de "D" a "A"
    Entonces la transferencia queda "approved"

Escenario: Las transacciones llevan la moneda de cada lado (R5)
    Cuando transfiero 1000 centavos de "D" a "A"
    Entonces "{id}_debit" tiene currency "usd" y amount 10
    Y "{id}_credit" tiene currency "quetzal" y amount 80

Escenario: La conversión es atómica (R6)
    Dado que falla la escritura del saldo destino
    Cuando solicito transferir 1000 centavos de "D" a "A"
    Entonces ningún saldo cambia
    Y no existe "transfers/{id}"

Escenario: Reintento con el mismo id no vuelve a convertir (R7)
    Dado que ya ejecuté la transferencia "T1" de 1000 centavos de "D" a "A"
    Cuando vuelvo a enviar "T1" con los mismos datos
    Entonces se devuelve el resultado original
    Y el saldo de "A" no cambia de nuevo
