## Contexto

El resumen cuenta cada reserva por su fecha de entrada: total ganado, cantidad, IVA, canales y ventas del día. La ocupación cuenta las noches que caen en el período. El flujo de caja parte del total ganado y resta en cada mes el IVA del anterior.

## Decisiones

### 1. Se guarda el mes en que cuenta, nada más

`cash_flow_carryovers` tiene una fila por reserva que pasa, con el primer día del mes en que cuenta. El servidor calcula ese mes desde la fecha de entrada, nunca desde el formulario. El monto no se guarda: se lee siempre de la reserva. Así un pago que se registra después entra solo en el mes al que pasó, con todos los pagos de la reserva, y una cancelada deja de sumar.

### 2. Una sola regla para todo el resumen

El día en que cuenta una reserva es el mayor entre su entrada y el primer día del mes al que pasó. Todas las consultas del resumen usan esa misma expresión, así que la reserva sale completa de un mes y entra completa en el otro, y las tarjetas, los gráficos y el flujo de caja siempre calzan. En «Ventas del mes» aparece el día 1.

Si se cambian las fechas y la entrada cae en el mes al que había pasado, o después, vuelve a contar por su entrada.

### 3. El IVA pasa con la reserva

Es lo que decidió el administrador: al pasar una reserva, pasa todo. Su IVA se muestra en «IVA del mes» del mes al que pasó, y el flujo de caja lo resta en el que le sigue. Un IVA puesto a mano se respeta.

### 4. Las noches también pasan

Las noches anteriores al mes al que pasa la reserva se suman a la ocupación de ese mes, y las que ya eran de ese mes o posteriores quedan donde estaban. Como la capacidad del mes no cambia, la suma podría superar las noches disponibles: el porcentaje se detiene en 100 %.

### 5. El remanente es ingreso del mes

Está dentro de «Total ganado», por lo que cuenta en las utilidades y en los márgenes del mes que lo recibe. El flujo de caja solo lo muestra aparte, con sus reservas. En el año completo se nombran solo las que cruzan de diciembre a enero.

### 6. Una página propia en Reservas

Elegir es revisar las reservas de un mes, así que la página las muestra con la más reciente primero y una casilla por reserva, que se guarda al marcarla. El listado general ya tiene diez columnas y mezcla meses.

### 7. El detalle del remanente es prescindible

Es una consulta más, por la misma conexión que los gastos y el IVA. Si falla, el flujo de caja dice que no pudo mostrar cuáles son; los montos no dependen de ella.
