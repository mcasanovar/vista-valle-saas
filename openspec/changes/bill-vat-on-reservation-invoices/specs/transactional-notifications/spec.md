## ADDED Requirements

### Requirement: IVA en los avisos de reservas con factura
Los correos con el detalle de una reserva y el aviso de Telegram SHALL mostrar total neto, IVA y total con factura cuando la reserva solicite factura, y NO SHALL cambiar cuando no la solicite.

#### Scenario: Aviso de una reserva con factura
- **WHEN** se entrega el aviso de una reserva de 100.000 netos con factura
- **THEN** muestra 100.000 netos, 19.000 de IVA y 119.000 en total
