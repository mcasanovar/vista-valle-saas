## Why

El administrador quiere regalar descuentos puntuales: crear un cupón en el panel, mandar su link por correo o WhatsApp y que la persona lo use una sola vez al reservar en la web. El link debe abrir un cupón llamativo, como uno físico.

## What Changes

- El panel SHALL tener una sección «Cupones» para crear cupones de porcentaje (1 a 100) o de monto fijo, con vencimiento de máximo un año, y verlos en una tabla con su estado.
- Cada cupón SHALL tener una página propia `/cupon/<código>` con un diseño de boleto, movimiento y vista previa para WhatsApp y correo.
- La pre-reserva SHALL permitir aplicar un código, con cualquier medio de pago.
- Toda reserva SHALL mostrar si llegó con o sin cupón y sus detalles (código, porcentaje o monto fijo, valor, descuento y estado) en las tablas y el detalle del panel, el correo, Telegram y la confirmación.
- Los cupones SHALL ser imposibles de adivinar o falsificar y usables una sola vez, validados siempre en el servidor (design decisión 7).
- El cupón SHALL quedar tomado al reservar, usarse al registrarse el pago y liberarse si la reserva se cancela o la persona no llega antes de pagar.

## Non-goals

- El panel no envía el correo por sí mismo: abre el correo o WhatsApp del administrador con el texto y el link.
- No se aplican cupones a reservas manuales del panel ni a cotizaciones de empresa.
- No se pueden editar ni anular cupones ya creados, ni quitar el cupón de una reserva.

## Capabilities

### New Capabilities

- `discount-coupons`: creación, página pública, canje y liberación de cupones.

### Modified Capabilities

- `booking-engine`: descuento de cupón en la reserva pública.
- `reservation-administration`: ediciones de una reserva con cupón.
- `payment-processing`: pago de 0 cuando el cupón cubre todo.

## Impact

- Migración `0020_discount_coupons`: tabla `coupons` y `payments.amount_clp >= 0`. **Debe aplicarse antes de desplegar este código.**
- `src/features/coupons/*` (nuevo), repositorios de reservas y retenciones (mock y Drizzle), cobro administrativo, pre-reserva, confirmación, correos y Telegram.
