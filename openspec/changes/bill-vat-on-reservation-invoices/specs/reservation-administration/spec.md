## ADDED Requirements

### Requirement: IVA en reservas con factura
El sistema SHALL tratar el total de una reserva como neto y, cuando la reserva solicite factura, SHALL cobrar ese neto más un 19 % de IVA redondeado al peso. SHALL permitir agregar o quitar la factura en reservas de cualquier origen y estado, ajustando el saldo pendiente sin modificar pagos aprobados, y SHALL mostrar neto, IVA y total con factura en el detalle.

#### Scenario: Agregar factura a una reserva sin pagar
- **WHEN** el administrador agrega la factura a una reserva de 100.000 netos con pago pendiente
- **THEN** el saldo pendiente queda en 119.000

#### Scenario: Agregar factura a una reserva ya pagada
- **WHEN** el administrador agrega la factura a una reserva completada cuyo neto ya fue cobrado
- **THEN** el sistema abre un saldo pendiente por el IVA

#### Scenario: Quitar la factura
- **WHEN** el administrador quita la factura de una reserva con pago pendiente
- **THEN** el saldo pendiente vuelve al neto

#### Scenario: Reserva cancelada
- **WHEN** el administrador agrega la factura a una reserva cancelada
- **THEN** el sistema guarda los datos sin abrir un cobro

#### Scenario: Edición posterior
- **WHEN** cambia la estadía o el valor por noche de una reserva con factura
- **THEN** el saldo se concilia contra el nuevo neto más su IVA
