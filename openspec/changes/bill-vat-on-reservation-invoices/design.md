## Contexto

La reserva guarda `total_clp` y los datos de factura (`invoice_requested` y cinco campos). No existía ningún concepto de IVA. El pago `pay_at_property` pendiente es la fuente de lo que falta cobrar.

## Decisiones

### 1. El IVA se deriva, no se persiste

`IVA = round(neto × 19 / 100)` en `invoice-amounts.ts`. Sin columnas ni migración: el monto sigue cualquier edición posterior de la estadía o del valor por noche, y la vista previa (que comparte base de datos con producción) no requiere cambios de esquema.

### 2. `total_clp` sigue siendo neto

Lo que se cobra (`amountDueClp`) se usa al crear el pago pendiente y al conciliar pagos. Los pagos aprobados nunca se modifican.

### 3. Agregar o quitar la factura concilia el saldo

Solo cuando cambia `invoice_requested` se reutiliza `reconcileNightlyRatePayments`: ajusta o crea el pendiente, lo cancela si no queda saldo y nunca abre un cobro en una reserva cancelada. La escritura es atómica con la de la factura. Corregir solo los datos tributarios no toca los pagos.

### 4. IVA del resumen con el criterio de los demás valores

Reservas `confirmed` o `completed` con factura cuya entrada cae en el periodo, pagadas o no, sumando el IVA redondeado por reserva.

### 5. Pago en línea fuera de alcance

`publicOnlineCheckoutCandidate` no admite los campos de factura y la retención no los guarda; incluirlos requiere una migración y una decisión aparte. La pre-reserva anuncia el total con IVA solo para «pagar al llegar».
