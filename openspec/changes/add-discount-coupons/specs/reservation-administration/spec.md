## ADDED Requirements

### Requirement: Ediciones de una reserva con cupón
El sistema SHALL recalcular el descuento al cambiar la estadía, el valor por noche o el origen, y NO SHALL permitir extender una reserva no pagada más allá del vencimiento de su cupón.

#### Scenario: Cupón de porcentaje con una noche más
- **WHEN** se agrega una noche a una reserva con 10 % de descuento
- **THEN** el total queda en el 90 % de la nueva suma

### Requirement: El cupón visible en la orden
El sistema SHALL indicar en cada reserva si tiene cupón y, cuando lo tenga, SHALL mostrar su código, si es porcentaje o monto fijo, su valor, el descuento aplicado y su estado en la lista y el detalle del panel, en el aviso por correo y en Telegram.

#### Scenario: Reserva sin cupón
- **WHEN** el administrador mira una reserva sin cupón
- **THEN** la lista, el detalle y los avisos dicen «sin cupón»

#### Scenario: Reserva cancelada con cupón
- **WHEN** se cancela una reserva sin pagar
- **THEN** la reserva sigue mostrando el cupón como liberado
