## ADDED Requirements

### Requirement: IVA del periodo en la pantalla Resumen
La pantalla Resumen SHALL mostrar la suma del IVA de las reservas confirmadas o completadas con factura cuya entrada cae en el mes o año seleccionado, estén o no pagadas.

#### Scenario: Mes con facturas
- **WHEN** el mes tiene una reserva confirmada de 100.000 netos con factura y otra sin factura
- **THEN** el resumen muestra 19.000 de IVA

#### Scenario: Reserva cancelada
- **WHEN** una reserva con factura está cancelada
- **THEN** su IVA no se suma
