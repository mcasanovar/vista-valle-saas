## ADDED Requirements

### Requirement: Creación de cupones en el panel
El sistema SHALL permitir a un administrador crear un cupón de porcentaje entre 1 y 100 o de monto fijo positivo, de un solo uso, con vencimiento no posterior a un año desde su creación, y SHALL listar los cupones con su estado.

#### Scenario: Vencimiento sobre el tope
- **WHEN** el administrador indica un vencimiento a más de un año
- **THEN** el sistema rechaza el cupón

### Requirement: Página del cupón
El sistema SHALL mostrar cada cupón en `/cupon/<código>` con su descuento, código, vencimiento y estado, sin indexación por buscadores.

#### Scenario: Cupón ya usado
- **WHEN** alguien abre un cupón usado
- **THEN** la página lo marca como usado y no ofrece reservar

### Requirement: Uso único
El sistema SHALL dejar el cupón tomado al crear la reserva o la retención, SHALL marcarlo usado al registrarse el pago y SHALL liberarlo si la reserva no pagada se cancela o queda como «no se presentó», o si la retención termina sin pago.

#### Scenario: Dos reservas con el mismo código
- **WHEN** un cupón tomado se ingresa en otra reserva
- **THEN** el sistema rechaza la segunda

#### Scenario: Cancelación antes de pagar
- **WHEN** se cancela una reserva con cupón y pago pendiente
- **THEN** el cupón vuelve a estar disponible
