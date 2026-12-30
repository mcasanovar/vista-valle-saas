## ADDED Requirements

### Requirement: Montos con IVA visibles en el listado y el detalle
El sistema SHALL mostrar, en el listado y en el detalle de una reserva que solicita factura, su valor neto, el monto del IVA (19 %) y el total con IVA. Una reserva sin factura SHALL mostrar solo su total. Al agregar o quitar la factura, ambas vistas SHALL reflejar el cambio sin recargar la página a mano.

#### Scenario: Reserva con factura en el listado
- **WHEN** el administrador ve el listado y una reserva de 100.000 netos solicita factura
- **THEN** la columna del total muestra 119.000, con el neto de 100.000 y el IVA de 19.000

#### Scenario: Reserva sin factura en el listado
- **WHEN** el administrador ve el listado y una reserva de 100.000 no solicita factura
- **THEN** la columna del total muestra solo 100.000

#### Scenario: Reserva con factura en el detalle
- **WHEN** el administrador abre el detalle de una reserva de 100.000 netos que solicita factura
- **THEN** el sistema muestra el total neto de 100.000, el IVA de 19.000 y el total con factura de 119.000

#### Scenario: Agregar la factura a una reserva existente
- **WHEN** el administrador guarda los datos de factura en el detalle y vuelve al listado
- **THEN** el detalle y el listado muestran el IVA y el total con IVA
