## Contexto

La reserva guarda `total_clp` como neto y el IVA se deriva de él. El pago en línea pasa por una retención (`reservation_holds`) antes de existir la reserva.

## Decisiones

### 1. `total_clp` es el neto ya descontado

El descuento se resta antes de guardar el total de la reserva o de la retención. Así pagos, IVA, resumen del panel y avisos usan el monto correcto sin cambios. Las habitaciones conservan su subtotal sin descuento, y la diferencia es el descuento que se muestra.

### 2. Todo el estado del cupón vive en `coupons`

No se agregan columnas a reservas ni a retenciones. El estado se deriva: `redeemed_at` es usado; `reservation_id` o un `hold_id` vigente es tomado; si no, está disponible hasta `expires_on`. Borrar una retención libera su cupón.

### 3. El cupón se toma dentro de la transacción de la reserva

El adaptador bloquea la fila (`FOR UPDATE`), la valida y la asocia en la misma transacción, por lo que dos reservas no pueden tomar el mismo cupón.

### 4. Un año es el tope en cualquier caso

La reserva se hace y la estadía termina a más tardar el día de vencimiento. Mientras no esté pagada, el panel no permite mover la salida más allá.

### 5. Se usa con el pago

Cobro presencial, «marcar como pagado» y la aprobación del pago en línea marcan el cupón como usado. Cancelar o marcar «no se presentó» libera solo un cupón todavía no usado.

### 6. Cupón que cubre todo

La reserva crea un pago pendiente de 0 que el administrador registra para usar el cupón. El pago en línea se rechaza, porque no hay nada que cobrar.

### 7. El código es el secreto

Ocho caracteres aleatorios sin letras ambiguas. La página no se indexa y la consulta del código tiene límite de intentos. La tabla tiene RLS habilitado.
