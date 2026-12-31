## Why

A veces el administrador cierra el mes, paga los gastos y reparte las utilidades, y después llegan más reservas con entrada en ese mismo mes. Esa plata ya no es del mes cerrado: la va a usar en el siguiente. Hoy el flujo de caja la suma igual al mes de la entrada, así que un mes cerrado cambia y el siguiente no la muestra.

## What Changes

- En Reservas SHALL haber una página para elegir, entre las reservas con entrada en un mes, las que pasan al mes siguiente. Desmarcarlas lo deshace.
- El flujo de caja del mes de la entrada SHALL descontar las reservas que pasan, y el del mes siguiente SHALL sumarlas solo, como «Remanente del mes anterior», con el detalle de cuáles son.
- El año completo SHALL mover solo lo que cruza de un año a otro.

## Non-goals

- No cambian las fechas, los pagos, las facturas ni el estado de la reserva.
- No cambian «Total ganado», «IVA del mes» ni los demás cuadros del resumen: siguen contando por fecha de entrada.
- El IVA de la reserva sigue en su mes de entrada (decisión 3).
- No se cierra ni se bloquea un mes, y no se ingresa un remanente a mano.

## Capabilities

### Modified Capabilities

- `admin-cash-flow`: los ingresos consideran las reservas que pasan de un mes a otro.
- `reservation-administration`: elegir las reservas que pasan al mes siguiente.

## Impact

- Migración `0023_cash_flow_carryovers`: tabla `cash_flow_carryovers`, con RLS. No modifica tablas existentes. **Debe aplicarse antes de desplegar este código a producción**; sin ella el resumen funciona, el flujo de caja cuenta cada reserva en su mes y lo dice, y la página nueva avisa que no pudo cargar.
- `app/(admin-protected)/admin/reservas/mes-siguiente` (nueva) y un enlace desde el listado.
- `src/features/admin/cash-flow*.ts(x)`, `dashboard.ts` y `src/infrastructure/database/cash-flow-carryover-repository.ts` (nuevo).
- Los nombres de los huéspedes del remanente quedan en `cashFlow`, que el asistente no envía al proveedor del modelo.
- Sin variables de entorno nuevas.
