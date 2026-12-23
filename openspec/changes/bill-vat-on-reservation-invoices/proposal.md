## Why

Hoy «Solicitar factura» guarda solo los datos tributarios: la reserva no refleja el IVA ni el monto a facturar. El administrador definió que el valor ingresado en una reserva es siempre **neto** y que, si lleva factura, se factura el 19 % sobre ese valor. También quiere ver en el resumen del panel el total de IVA del mes, y poder agregar la factura a una reserva en cualquier estado.

## What Changes

- Una reserva con factura SHALL tener un monto a cobrar igual a su total neto más el 19 % de IVA. El total neto de la reserva, sus habitaciones y sus valores por noche no cambian.
- El saldo pendiente SHALL ajustarse al agregar o quitar la factura, y las ediciones de estadía, valor por noche y origen SHALL conciliar contra el monto con IVA.
- El detalle administrativo, el formulario de reserva manual, la pre-reserva pública, la confirmación, los correos y el aviso de Telegram SHALL mostrar el IVA cuando hay factura.
- El resumen del panel SHALL mostrar el total de IVA del periodo, agrupado igual que sus demás valores mensuales (fecha de entrada, reservas confirmadas o completadas).
- La factura se puede agregar o quitar en reservas de cualquier origen y estado (ya era así; queda especificado junto con su efecto en los pagos).

## Non-goals

- El pago en línea (Fintoc, Mercado Pago) no cambia: hoy ese flujo no recibe los datos de factura y cobra el neto.
- No se emiten documentos tributarios ni se guarda un monto de factura ingresado a mano.
- No se recalculan los pagos de reservas con factura creadas antes de este cambio.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `reservation-administration`: IVA sobre reservas con factura y conciliación de pagos.
- `booking-engine`: IVA informado y cobrado en la reserva pública con pago al llegar.
- `transactional-notifications`: avisos con neto, IVA y total.
- `admin-dashboard-shell`: total de IVA del periodo en el resumen.

## Impact

- `src/features/reservations/invoice-amounts.ts` (nuevo): única regla de cálculo.
- `edit-reservation-invoice.ts`, `edit-reservation-stay.ts`, `edit-reservation-nightly-rates.ts`, `edit-reservation-origin.ts` y ambos repositorios de reservas.
- Panel, pre-reserva, confirmación y renderizadores de correo y Telegram.
- Sin migraciones ni variables nuevas.
