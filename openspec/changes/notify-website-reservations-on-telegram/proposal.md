## Why

La alerta administrativa de una reserva nueva del sitio web llega hoy solo por correo. El administrador quiere enterarse en el momento, desde el teléfono, sin abrir la bandeja de entrada: un aviso en Telegram con lo esencial de la reserva.

## What Changes

- Cada reserva confirmada originada en el sitio web SHALL encolar, además de los correos actuales, un aviso administrativo por Telegram, en la misma transacción y con la misma regla de origen que la alerta por correo.
- El aviso SHALL informar el código de reserva, la fecha y hora en que se hizo, las fechas de entrada y salida, el nombre y el correo del huésped, cada habitación con su valor por noche, la cantidad de noches y su subtotal, y el total de la reserva.
- El canal es opcional: se activa solo cuando `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` están configurados. Sin ellos no se encola nada y el correo funciona igual que hoy.
- Un fallo de Telegram nunca revierte la reserva ni afecta la entrega de los correos: el aviso usa el mismo outbox, el mismo intento inmediato después de la respuesta y la misma política de reintentos que los correos.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `transactional-notifications`: agrega el aviso administrativo por Telegram para las reservas web confirmadas.

## Impact

- `src/config/server.ts`, `.env.example`, `.env.test.example`: variables opcionales `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`.
- `src/features/notifications/telegram-adapter.ts` (nuevo): adaptador tipado server-only del Bot API, con clasificación de fallos transitorios y permanentes y un adaptador mock.
- `src/features/notifications/telegram-message-renderer.ts` (nuevo): texto plano del aviso.
- `src/features/notifications/outbox.ts` y `src/infrastructure/database/notification-outbox-repository.ts`: nuevo tipo de intent `reservation_confirmed_admin_telegram`, escrito junto a los correos de confirmación.
- `src/features/notifications/delivery-worker.tsx`: el worker elige el adaptador según el tipo de intent; el reclamo, los reintentos y la traza son los mismos.
- `src/features/notifications/template-data-source.ts` y `src/infrastructure/database/notification-template-data-source.ts`: datos del aviso leídos desde la reserva persistida.
- `src/features/notifications/scheduled-processor.ts` y `src/infrastructure/database/notification-processor-source.ts`: el procesador del outbox incluye el nuevo tipo.
- Sin migraciones: `notification_outbox.type` es texto y el intent usa el payload jsonb existente.
