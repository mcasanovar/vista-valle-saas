## ADDED Requirements

### Requirement: Pago de cero por cupón
El sistema SHALL aceptar un pago pendiente de 0 cuando un cupón cubre la reserva completa, y SHALL permitir registrarlo para marcar el cupón como usado.

#### Scenario: Reserva cubierta por el cupón
- **WHEN** el administrador registra el pago de 0
- **THEN** el cupón queda usado
