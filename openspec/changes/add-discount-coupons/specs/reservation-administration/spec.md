## ADDED Requirements

### Requirement: Ediciones de una reserva con cupón
El sistema SHALL recalcular el descuento al cambiar la estadía, el valor por noche o el origen, y NO SHALL permitir extender una reserva no pagada más allá del vencimiento de su cupón.

#### Scenario: Cupón de porcentaje con una noche más
- **WHEN** se agrega una noche a una reserva con 10 % de descuento
- **THEN** el total queda en el 90 % de la nueva suma
