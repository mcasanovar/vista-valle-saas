## Why

El aviso por Telegram de cada reserva web (`notify-website-reservations-on-telegram`) ya está en producción. El administrador pidió que las solicitudes de cotización empresarial también le lleguen por Telegram, porque son oportunidades de venta que conviene responder rápido.

## What Changes

- Cada solicitud de cotización empresarial aceptada SHALL encolar, además de sus dos correos (cliente y administración), un aviso administrativo por Telegram, en la misma transacción y con la misma idempotencia.
- El aviso SHALL informar cuándo se pidió, empresa, contacto y correo, entrada y salida, personas, estacionamiento, cada línea con cantidad, valor por noche, noches y subtotal, el desayuno si se pidió, y el total estimado, y SHALL aclarar que no es una reserva confirmada.
- Igual que el aviso de reservas, se activa solo con `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` configurados, y su fallo no afecta la cotización ni sus correos.
- El detalle de la cotización en el panel nombra el nuevo intent como «Aviso por Telegram».

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `transactional-notifications`: agrega el aviso administrativo por Telegram para las solicitudes de cotización empresarial.

## Impact

- `src/features/notifications/outbox.ts` y `src/infrastructure/database/notification-outbox-repository.ts`: nuevo tipo de intent `company_quotation_admin_telegram`, escrito en `writeCompanyQuotationRequested`.
- `src/features/notifications/telegram-message-renderer.ts`: `renderCompanyQuotationTelegramMessage`.
- `src/features/notifications/delivery-worker.tsx`: el camino de Telegram reconoce los dos tipos y lee la cotización con la misma fuente de datos que su correo.
- `src/infrastructure/database/notification-processor-source.ts`: el procesador del outbox incluye el nuevo tipo.
- `app/(admin-protected)/admin/cotizaciones/[id]/page.tsx`: etiqueta del nuevo intent.
- Sin migraciones ni variables nuevas.
