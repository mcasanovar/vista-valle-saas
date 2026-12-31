## Why

A veces el administrador cierra el mes, paga los gastos y reparte las utilidades, y después llegan más reservas con entrada en ese mismo mes. Esa plata ya no es del mes cerrado: la va a usar en el siguiente. Hoy el resumen la cuenta igual en el mes de la entrada, así que un mes cerrado cambia y el siguiente no la muestra.

## What Changes

- En Reservas SHALL haber una página para elegir, entre las reservas con entrada en un mes, las que pasan al mes siguiente. Desmarcarlas lo deshace.
- Una reserva que pasa SHALL salir de todo el resumen del mes de su entrada y contar en todo el del mes siguiente: total ganado, reservas, IVA, ocupación, canales, ventas y flujo de caja.
- El flujo de caja SHALL mostrar cuánto de sus ingresos es «Remanente del mes anterior», con el detalle de cuáles reservas son.
- El año completo SHALL mover solo lo que cruza de un año a otro.

## Non-goals

- No cambian las fechas, los pagos, la factura ni el estado de la reserva, y tampoco el calendario ni la disponibilidad.
- «Reservas recientes» y «Alertas abiertas» no dependen del mes y siguen igual.
- No se cierra ni se bloquea un mes, y no se ingresa un remanente a mano.

## Capabilities

### Modified Capabilities

- `admin-dashboard-shell`: el resumen cuenta cada reserva en el mes al que pasó.
- `admin-cash-flow`: el remanente del mes anterior, dentro de los ingresos.
- `reservation-administration`: elegir las reservas que pasan al mes siguiente.

## Impact

- Migración `0023_cash_flow_carryovers`: tabla `cash_flow_carryovers`, con RLS. No modifica tablas existentes. **Debe aplicarse antes de desplegar este código**: las consultas del resumen la leen.
- `app/(admin-protected)/admin/reservas/mes-siguiente` (nueva) y un enlace desde el listado.
- `src/infrastructure/database/admin-dashboard-summary-source.ts`: el día en que cuenta cada reserva.
- `src/features/admin/cash-flow*.ts(x)`, `dashboard.ts` y `src/infrastructure/database/cash-flow-carryover-repository.ts` (nuevo).
- Los nombres de los huéspedes del remanente quedan en `cashFlow`, que el asistente no envía al proveedor del modelo.
- Sin variables de entorno nuevas.
