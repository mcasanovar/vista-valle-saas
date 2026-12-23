## ADDED Requirements

### Requirement: IVA informado en la reserva pública con factura
Cuando el huésped solicite factura y elija pagar al llegar, el sistema SHALL informar el IVA y el total antes de confirmar, y SHALL crear el pago pendiente y mostrar la confirmación por ese total.

#### Scenario: Solicitud de factura al reservar
- **WHEN** el huésped marca «Solicitar factura» y «pagar al llegar» está disponible
- **THEN** la pre-reserva muestra el total con el 19 % de IVA
