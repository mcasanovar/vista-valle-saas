## Contexto

La reserva guarda `total_clp` como neto y el IVA se deriva de él. El pago en línea pasa por una retención (`reservation_holds`) antes de existir la reserva.

## Decisiones

### 1. `total_clp` es el neto ya descontado

El descuento se resta antes de guardar el total de la reserva o de la retención. Así pagos, IVA, resumen del panel y avisos usan el monto correcto sin cambios. Las habitaciones conservan su subtotal sin descuento, y la diferencia es el descuento que se muestra.

### 2. El estado vive en `coupons` y el historial en `reservation_coupons`

No se agregan columnas a reservas ni a retenciones. `reservation_coupons` guarda con qué cupón se hizo cada reserva, así la orden lo sigue mostrando aunque el código se libere y se use en otra. El estado se deriva: `redeemed_at` es usado; `reservation_id` o un `hold_id` vigente es tomado; si no, está disponible hasta `expires_on`. Borrar una retención libera su cupón.

### 3. El cupón se toma dentro de la transacción de la reserva

El adaptador bloquea la fila (`FOR UPDATE`), la valida y la asocia en la misma transacción, por lo que dos reservas no pueden tomar el mismo cupón.

### 4. Un año es el tope en cualquier caso

La reserva se hace y la estadía termina a más tardar el día de vencimiento. Mientras no esté pagada, el panel no permite mover la salida más allá.

### 5. Se usa con el pago

Cobro presencial, «marcar como pagado» y la aprobación del pago en línea marcan el cupón como usado. Cancelar o marcar «no se presentó» libera solo un cupón todavía no usado.

### 6. Cupón que cubre todo

La reserva crea un pago pendiente de 0 que el administrador registra para usar el cupón. El pago en línea se rechaza, porque no hay nada que cobrar.

### 7. Seguridad

- **El código es el único secreto.** Doce caracteres aleatorios (generador criptográfico, sin sesgo, sin letras ambiguas): unas 8 x 10^17 combinaciones.
- **El cupón no viaja en el link.** El valor, el vencimiento y el estado están solo en la base de datos; el navegador envía el código y el servidor calcula. Copiar o alterar el diseño o la URL no crea ni cambia un cupón.
- **Un solo uso real.** La fila del cupón se bloquea (`FOR UPDATE`) dentro de la transacción de la reserva; la segunda petición espera y ve el cupón tomado. El pago y el canje se escriben en una misma transacción.
- **Nadie escribe desde fuera.** Solo un administrador autenticado crea cupones; las tablas tienen RLS sin políticas, así que las claves públicas de Supabase no pueden leerlas ni escribirlas.
- **Link libre.** El cupón no se amarra a un correo (decisión del administrador). La página muestra: «Este cupón es de uso único. Te recomendamos no compartir el enlace, ya que otra persona podría utilizarlo antes que tú».
- **Menos exposición.** La consulta es un POST (el código no queda en registros por la URL), la página no se indexa y las consultas tienen límite por cliente.

Riesgos que quedan: el link es al portador (quien lo reciba reenviado puede usarlo, una vez); alguien con el link puede tomar el cupón con una reserva «pagar al llegar» falsa hasta que se cancele; el límite de intentos es por instancia del servidor.

## Pago en línea que no se completa
Sin cuentas de huésped, la liberación se apoya en el id aleatorio del pago, que solo conoce el navegador que lo inició. Tres caminos: el aviso de rechazo del proveedor, la página de vuelta (`/reservar/cancelado`) y la pre-reserva (botón atrás). En todos se cierra primero el checkout y se libera solo si no hay dinero cobrado o por llegar. Si nadie vuelve, la retención de 15 minutos vence sola y el link de Mercado Pago vence con ella.

Una retención con un pago sin reserva no se puede borrar (`payments_reference_target` exige que el pago apunte a una reserva o a una retención): se marca vencida y se le quita el cupón.
