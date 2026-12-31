## ADDED Requirements

### Requirement: Elegir reservas que pasan al mes siguiente
El sistema SHALL ofrecer en Reservas una página con las reservas vigentes que tienen entrada en un mes, de la más reciente a la más antigua, para marcar las que el flujo de caja cuenta en el mes siguiente. El administrador SHALL poder cambiar de mes y deshacer cada marca. Marcar una reserva no SHALL cambiar sus fechas, pagos, factura ni estado.

#### Scenario: Reserva de diciembre
- **WHEN** el administrador marca una reserva con entrada el 30 de diciembre de 2026
- **THEN** el sistema guarda que cuenta en enero de 2027 y lo indica en la reserva

#### Scenario: Deshacer
- **WHEN** el administrador desmarca la reserva
- **THEN** vuelve a contar en el mes de su entrada

#### Scenario: Reserva sin pago
- **WHEN** la reserva marcada todavía no tiene su pago registrado
- **THEN** el sistema indica que está pendiente y que entrará en el mes al que pasa cuando se registre

#### Scenario: Persona no autorizada
- **WHEN** alguien sin sesión de administrador intenta ver la página o marcar una reserva
- **THEN** el sistema rechaza la operación sin escribir nada
