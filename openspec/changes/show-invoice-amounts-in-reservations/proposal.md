## Why

Desde `bill-vat-on-reservation-invoices`, una reserva con factura se cobra con el 19 % de IVA sobre su valor neto, y el detalle ya muestra el desglose. El listado de reservas, en cambio, sigue mostrando solo el neto, así que el administrador no ve ahí cuánto se factura realmente. Pidió ver, tanto en el listado como en el detalle, el neto, el IVA y el total con IVA; que el «Total ganado» del resumen incluya todo el IVA facturado, y que registrar un cobro considere el IVA.

## What Changes

- La columna «Total» del listado SHALL mostrar, en una reserva con factura, el total con IVA y debajo el neto y el IVA. Una reserva sin factura se ve igual que antes.
- El detalle conserva su desglose de neto, IVA y total con factura; queda cubierto por una prueba.
- «Total ganado» SHALL sumar los pagos aprobados más el IVA de las reservas con factura que esos pagos todavía no incluyen. El neto de una reserva sin pagos sigue fuera.
- El formulario para registrar un cobro SHALL proponer el saldo con IVA también justo después de agregar la factura; hasta ahora podía conservar el monto anterior.
- Al agregar o quitar la factura, el listado y el resumen SHALL reflejar el cambio al volver a ellos, igual que con las demás ediciones de una reserva.

## Non-goals

- No cambia el cálculo del IVA ni se modifican pagos o reservas existentes.
- El desglose por canal y el gráfico de ventas diarias siguen contando solo pagos recibidos, así que pueden sumar menos que «Total ganado».
- No cambia el sitio público, los correos ni los avisos de Telegram.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `reservation-administration`: montos con IVA visibles en el listado y en el detalle, y cobro presencial con IVA.
- `admin-dashboard-shell`: total ganado con todo el IVA facturado.

## Impact

- `src/features/admin/reservation-total.tsx` (nuevo): celda del total, sobre la regla existente de `invoice-amounts.ts`.
- `app/(admin-protected)/admin/reservas/page.tsx`: usa esa celda.
- `src/features/admin/edit-reservation-invoice-action.ts`: revalida también el listado y el resumen.
- `src/features/reservations/invoice-amounts.ts`: IVA que los pagos aprobados todavía no cubren.
- `admin-dashboard-summary-source.ts`, `dashboard.ts` y `admin-dashboard-view.tsx`: total ganado.
- `src/features/payments/pay-at-property-collection-form.tsx`: el monto sigue al saldo.
- Sin migraciones ni variables nuevas.
