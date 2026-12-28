## ADDED Requirements

### Requirement: Cupón en la reserva pública
El sistema SHALL permitir aplicar un código de cupón en la pre-reserva, SHALL mostrar el descuento y el total, y SHALL validar y calcular el descuento en el servidor al confirmar.

#### Scenario: Estadía que termina después del vencimiento
- **WHEN** la salida es posterior al vencimiento del cupón
- **THEN** el cupón no se aplica y se explica el motivo

#### Scenario: Cupón que cubre todo
- **WHEN** el descuento iguala el total
- **THEN** solo se puede confirmar pagando al llegar
