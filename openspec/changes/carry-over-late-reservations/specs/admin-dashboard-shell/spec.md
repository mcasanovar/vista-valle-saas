## ADDED Requirements

### Requirement: Reservas que pasan al mes siguiente en el resumen
Una reserva que el administrador pasó al mes siguiente SHALL contar en ese mes, y no en el de su entrada, en todo el contenido del resumen que depende del período: total ganado, reservas, IVA, canceladas y no-show, ocupación, desglose por canal, gráfico de ventas y flujo de caja. Las fechas de la reserva, el calendario, la disponibilidad, las reservas recientes y las alertas no SHALL cambiar.

#### Scenario: Reserva pagada de diciembre
- **WHEN** una reserva con factura, entrada el 30 de diciembre y 49.980 pagados pasa a enero
- **THEN** diciembre deja de contarla, y enero suma 49.980 al total ganado, una reserva, 7.980 de IVA y su monto en el canal y en las ventas del día 1

#### Scenario: Noches
- **WHEN** pasa a enero una reserva pagada con dos noches en diciembre y dos en enero
- **THEN** la ocupación de enero cuenta las cuatro y la de diciembre ninguna

#### Scenario: Mes completo
- **WHEN** las noches propias y las que pasaron superan las disponibles del mes
- **THEN** el porcentaje de ocupación es 100

#### Scenario: Cambio de fechas
- **WHEN** la entrada de una reserva cambia al mes al que había pasado, o a uno posterior
- **THEN** cuenta en el mes de su entrada

#### Scenario: Año completo
- **WHEN** el administrador selecciona un año
- **THEN** solo cambian de año las reservas que pasaron de diciembre a enero
