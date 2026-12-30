## Why

Desde `bill-vat-on-reservation-invoices`, una reserva con factura se cobra con el 19 % de IVA sobre su valor neto, y el detalle ya muestra el desglose. El listado de reservas, en cambio, sigue mostrando solo el neto, así que el administrador no ve ahí cuánto se factura realmente. Pidió ver, tanto en el listado como en el detalle, el neto, el IVA y el total con IVA.

## What Changes

- La columna «Total» del listado SHALL mostrar, en una reserva con factura, el total con IVA y debajo el neto y el IVA. Una reserva sin factura se ve igual que antes.
- El detalle conserva su desglose de neto, IVA y total con factura; queda cubierto por una prueba.
- Al agregar o quitar la factura, el listado y el resumen SHALL reflejar el cambio al volver a ellos, igual que con las demás ediciones de una reserva.

## Non-goals

- No cambia el cálculo del IVA, los pagos ni lo que se guarda en la reserva.
- No cambia el sitio público, los correos ni los avisos de Telegram.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `reservation-administration`: montos con IVA visibles en el listado y en el detalle.

## Impact

- `src/features/admin/reservation-total.tsx` (nuevo): celda del total, sobre la regla existente de `invoice-amounts.ts`.
- `app/(admin-protected)/admin/reservas/page.tsx`: usa esa celda.
- `src/features/admin/edit-reservation-invoice-action.ts`: revalida también el listado y el resumen.
- Sin migraciones ni variables nuevas.
