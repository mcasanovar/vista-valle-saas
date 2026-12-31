## ADDED Requirements

### Requirement: Remanente del mes anterior
El flujo de caja SHALL restar de los ingresos de un mes las reservas que pasan al siguiente y sumarlas a los ingresos de ese mes como «Remanente del mes anterior», con el detalle de cada reserva. El monto SHALL ser el que la reserva suma al total ganado en ese momento. Los demás indicadores del resumen no SHALL cambiar.

#### Scenario: Reservas tardías de diciembre
- **WHEN** diciembre tiene 500.000 de total ganado y dos de sus reservas, por 120.000, pasan a enero
- **THEN** los ingresos del flujo de caja de diciembre son 380.000, los de enero suman 120.000 de remanente y «Total ganado» de diciembre sigue en 500.000

#### Scenario: Pago posterior
- **WHEN** se registra el pago de una reserva que ya pasó a enero
- **THEN** la plata entra en el flujo de caja de enero y no en el de diciembre

#### Scenario: Reserva cancelada
- **WHEN** se cancela una reserva que había pasado al mes siguiente
- **THEN** deja de contar en ambos meses

#### Scenario: Cambio de fechas
- **WHEN** la entrada de una reserva cambia al mes al que había pasado, o a uno posterior
- **THEN** cuenta en el mes de su entrada

#### Scenario: Reserva con factura
- **WHEN** una reserva con factura y entrada en diciembre pasa a enero
- **THEN** su IVA sigue siendo de diciembre y se resta en enero

#### Scenario: Año completo
- **WHEN** el administrador selecciona un año
- **THEN** una reserva que pasó entre dos meses de ese año no cambia sus ingresos, y solo se mueven las que pasan de diciembre a enero

#### Scenario: Reservas que pasan no disponibles
- **WHEN** el sistema no puede leer qué reservas pasaron
- **THEN** el flujo de caja cuenta cada una en el mes de su entrada y lo indica
