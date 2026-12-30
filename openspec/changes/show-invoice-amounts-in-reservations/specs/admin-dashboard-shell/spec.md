## MODIFIED Requirements

### Requirement: Tarjetas KPI de la pantalla Resumen
El sistema SHALL presentar en la pantalla Resumen cuatro indicadores clave del período seleccionado (un mes, o el año completo): total ganado (monto), reservas del período (cantidad), ocupación promedio (porcentaje) y alertas abiertas (cantidad), cada uno con su variación respecto al periodo anterior cuando esté disponible. El indicador de alertas abiertas SHALL reflejar datos reales bajo contexto de producción, no solo bajo el contexto mock, y no se filtra por el período seleccionado.

#### Scenario: Datos operativos disponibles
- **WHEN** el sistema puede calcular los indicadores operativos a partir de las reservas y pagos registrados para el período seleccionado
- **THEN** el sistema muestra los cuatro indicadores con su valor actual y su variación

#### Scenario: Total ganado cuenta pagos aprobados y todo el IVA facturado
- **WHEN** el sistema calcula el total ganado del período
- **THEN** el sistema suma el monto de los pagos con estado aprobado asociados a reservas confirmadas o completadas cuya fecha de entrada cae en el período seleccionado, más el IVA de sus reservas con factura que esos pagos todavía no incluyen, sin contar dos veces un IVA ya cobrado y sin incluir el valor neto pendiente, rechazado ni reembolsado

#### Scenario: Factura pagada solo por el neto
- **WHEN** una reserva de 100.000 netos con factura tiene aprobado un pago de 100.000
- **THEN** aporta 119.000 al total ganado

#### Scenario: Factura cobrada con su IVA
- **WHEN** una reserva de 100.000 netos con factura tiene aprobado un pago de 119.000
- **THEN** aporta 119.000 al total ganado

#### Scenario: Factura sin pagos
- **WHEN** una reserva de 100.000 netos con factura no tiene pagos aprobados
- **THEN** aporta solo los 19.000 de IVA al total ganado

#### Scenario: Reservas del mes excluye canceladas y no-show
- **WHEN** el sistema calcula el indicador de reservas del período
- **THEN** el sistema cuenta únicamente las reservas en estado confirmada o completada cuya fecha de entrada cae en el período seleccionado, sin incluir las canceladas ni las que no se presentaron

#### Scenario: Pago pendiente en el mock administrativo
- **WHEN** una reserva mock tiene `paymentStatus` pendiente
- **THEN** el sistema no suma su `totalClp` en el total ganado del período, sin inferir el estado de pago a partir del estado de la reserva

#### Scenario: Alertas abiertas en producción
- **WHEN** el sistema calcula el indicador de alertas abiertas bajo contexto de producción
- **THEN** el sistema cuenta, como mínimo, pagos "al llegar" pendientes y conflictos de sincronización de canal a partir de datos persistidos, sin depender de datos mock ni devolver el indicador como no disponible únicamente por no estar en contexto mock. Notificaciones fallidas se suma a este conteo cuando exista un procesador de outbox de producción que pueda marcar una notificación como fallida; hasta entonces el indicador no las incluye.

#### Scenario: Datos operativos no disponibles
- **WHEN** el sistema no puede calcular los indicadores operativos
- **THEN** el sistema comunica explícitamente que el resumen operativo no está disponible, sin mostrar valores inventados ni tarjetas vacías silenciosas
