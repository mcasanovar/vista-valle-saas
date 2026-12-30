## Why

El resumen del panel muestra cuánto entró, pero no cuánto queda. El administrador quiere ver, hacia abajo, desde todos los ingresos del mes hasta lo que le queda en el bolsillo, descontando los gastos del recinto, las cuotas de los créditos y el IVA, y saber si el negocio es rentable. También quiere verlo para el año completo y completar los meses anteriores.

## What Changes

- El resumen SHALL mostrar, bajo «Reservas recientes», el flujo de caja del período: ingresos, gastos variables, gastos fijos, utilidad operacional, gastos financieros, utilidad después de créditos, IVA y utilidad neta, en ese orden.
- El IVA que se resta SHALL ser el del mes anterior, porque en Chile se paga al mes siguiente. El administrador SHALL poder cambiarlo a mano en cada mes y volver al calculado.
- Al final SHALL mostrar el margen operacional y el margen después de créditos.
- El administrador SHALL poder agregar, editar y eliminar gastos en cualquier mes, con concepto, monto y mes.
- La cuota de un crédito SHALL ingresarse una vez y repetirse todos los meses. Editarla o eliminarla no cambia los meses anteriores.
- «Copiar del mes anterior» SHALL traer los gastos fijos que falten, sin duplicarlos.
- Un mes sin gastos fijos ni variables SHALL quedar marcado, sin utilidades ni márgenes. El año SHALL indicar qué meses están así.

## Non-goals

- No se cargan gastos por el administrador ni se importan de otra fuente.
- No se calcula el impuesto a la renta ni el IVA de las compras: la utilidad neta descuenta el IVA de las facturas emitidas.
- No cambian «Total ganado», el IVA del período ni los demás cuadros del resumen.
- El asistente no lee ni escribe los gastos.

## Capabilities

### New Capabilities

- `admin-cash-flow`: gastos ingresados a mano, flujo de caja y márgenes del período.

### Modified Capabilities

- `admin-dashboard-shell`: el resumen incluye el flujo de caja.

## Impact

- Migración `0021_cash_flow_expenses`: tabla `cash_flow_expenses` y tipo `cash_flow_category`, con RLS. No modifica tablas existentes.
- Migración `0022_cash_flow_vat_amounts`: tabla `cash_flow_vat_amounts` para el IVA puesto a mano, con RLS. No modifica tablas existentes. Sin ella el flujo usa el IVA calculado y no ofrece editarlo.
- **Ambas deben aplicarse antes de desplegar este código a producción**; sin la primera el resumen funciona y el flujo de caja avisa que no pudo cargar los gastos.
- `src/features/admin/cash-flow*.ts(x)` (nuevos), `dashboard.ts`, `admin-dashboard-view.tsx` y la página del resumen.
- `src/infrastructure/database/cash-flow-expense-repository.ts` (nuevo).
- `financial-summary-tool.ts`: los gastos no se envían al proveedor del modelo.
- Sin variables de entorno nuevas.
