## Contexto

El flujo de caja parte de «Total ganado»: los pagos aprobados de las reservas vigentes con entrada en el período, más el IVA facturado que falta por cobrar. Cada mes resta el IVA de las facturas del mes anterior.

## Decisiones

### 1. Se guarda el mes en que cuenta, nada más

`cash_flow_carryovers` tiene una fila por reserva que pasa, con el primer día del mes en que cuenta. El servidor calcula ese mes desde la fecha de entrada, nunca desde el formulario. El monto no se guarda: se lee siempre de la reserva y es el mismo que ella suma a «Total ganado». Así un pago que se registra después entra solo en el mes al que pasó, con todos los pagos de la reserva, y una reserva cancelada o en la que nadie llegó deja de contar en ambos.

### 2. La marca vale mientras el mes sea posterior al de la entrada

Si se cambian las fechas y la entrada cae en el mes al que había pasado, o después, la reserva cuenta en el mes de su entrada como cualquiera.

### 3. El IVA no se mueve

El IVA se declara por la factura, no por el cierre de caja del administrador. Se sigue calculando por fecha de entrada y se resta al mes siguiente, que es justamente el mes al que pasa la reserva: ahí entran su pago y la resta de su IVA. Si la factura se emite en otro mes, el monto se corrige con «Editar IVA».

### 4. El remanente es ingreso del mes

Se suma a los ingresos, por lo que entra en las utilidades y en los márgenes del mes que lo recibe, y sale de los del mes cerrado. En el año completo, lo que se mueve entre dos meses del mismo año se anula; solo cambia lo que cruza de diciembre a enero. La suma de los meses y la de los años siguen siendo iguales al total.

### 5. Una página propia en Reservas

Elegir es revisar las reservas de un mes, así que la página las muestra con la más reciente primero y una casilla por reserva, que se guarda al marcarla. El listado general ya tiene diez columnas y mezcla meses.

### 6. Lectura prescindible

Es una consulta más, sobre una tabla pequeña y por la misma conexión que los gastos y el IVA. Si falla, el resto se muestra igual y el flujo de caja lo dice.
