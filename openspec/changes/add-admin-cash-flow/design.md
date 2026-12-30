## Contexto

El resumen ya calcula, por fecha de entrada, «Total ganado» (`totalEarnedClp`: pagos aprobados más el IVA facturado que falta por cobrar) y el IVA del período (`invoiceVatClp`).

## Decisiones

### 1. Ingresos es «Total ganado» y el IVA se resta al final

Los ingresos son la misma cifra de la tarjeta, con IVA incluido, y el IVA del mismo período se resta en el último paso. Es el orden que eligió el administrador. En consecuencia, la utilidad operacional, la utilidad después de créditos y ambos márgenes todavía incluyen el IVA; la utilidad neta no.

### 2. Una tabla, con el mes de inicio y de término

`cash_flow_expenses` guarda cada gasto con `starts_month` y `ends_month` (primer día del mes). Un gasto variable o fijo vale por un solo mes; una cuota (`financial`) no tiene término hasta que se elimina. Restricciones de la tabla lo exigen. El gasto lleva mes y no día porque el resumen se calcula por mes.

### 3. Editar o eliminar una cuota no cambia el pasado

La acción recibe el mes que se está viendo. Si la cuota empezó antes, se cierra en el mes anterior y, al editar, se crea otra desde el mes visto. Ambas escrituras van en una transacción con la fila bloqueada.

### 4. Copiar no duplica

La copia guarda de qué gasto viene (`copied_from_id`). Se omiten los ya copiados, aunque se les haya cambiado el nombre o el monto, y los que ya tienen el mismo concepto en el mes. Un índice único impide duplicados si la copia se pide dos veces a la vez.

### 5. Un mes sin gastos no muestra resultados

Sin gastos fijos ni variables, la utilidad sería igual a los ingresos y el margen quedaría inflado. Las cuotas no cuentan para esto. En el año, los totales se calculan con lo ingresado y se nombran los meses que faltan.

### 6. El año en curso cuenta las cuotas hasta el mes actual

Así el margen del año no descuenta cuotas que todavía no se pagan. Los meses que faltan también se cuentan solo hasta el mes actual.

### 7. Una consulta más, en paralelo y prescindible

Los gastos del período se leen en una sola consulta, junto a las que ya existían. Si falla, el resto del resumen se muestra igual y el flujo de caja lo dice, sin calcular utilidades. Al guardar, la acción devuelve los gastos del mes y la pantalla recalcula sin volver a cargar el resumen.

### 8. Seguridad

Cada acción exige al administrador y valida los datos en el servidor. La tabla tiene RLS sin políticas y sin permisos para las claves públicas.
