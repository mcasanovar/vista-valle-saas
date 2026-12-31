## ADDED Requirements

### Requirement: Remanente del mes anterior
El flujo de caja SHALL mostrar, dentro de los ingresos del mes, cuánto viene de reservas que pasaron desde el anterior como «Remanente del mes anterior», con el detalle de cada una. En el mes que dejaron SHALL nombrarlas sin sumarlas.

#### Scenario: Reservas tardías de diciembre
- **WHEN** dos reservas de diciembre por 120.000 pasan a enero, que tiene 300.000 propios
- **THEN** los ingresos de enero son 420.000, de los que 120.000 son remanente, y diciembre las nombra sin contarlas

#### Scenario: Pago posterior
- **WHEN** se registra el pago de una reserva que ya pasó a enero
- **THEN** la plata entra en enero y no en diciembre

#### Scenario: Reserva con factura
- **WHEN** una reserva con factura pasa de diciembre a enero
- **THEN** su IVA es de enero y el flujo de caja lo resta en febrero

#### Scenario: Detalle no disponible
- **WHEN** el sistema no puede leer cuáles reservas pasaron
- **THEN** muestra los ingresos completos y dice que no pudo nombrarlas
