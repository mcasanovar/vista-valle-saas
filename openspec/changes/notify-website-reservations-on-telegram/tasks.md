## 1. Configuración

- [x] 1.1 Agregar `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` opcionales a `src/config/server.ts`, leyendo valores vacíos como ausentes y sin validación de formato que pueda impedir el arranque (design decisión 3). Documentarlas en `.env.example` y dejarlas vacías en `.env.test.example`.

## 2. Adaptador y mensaje

- [x] 2.1 Crear `src/features/notifications/telegram-adapter.ts`: `getTelegramNotificationSettings`, `classifyTelegramHttpFailure` (429 y 5xx transitorios, resto permanente), `createTelegramNotificationAdapter`, `createTelegramBotApiTransport` (`sendMessage` sin `parse_mode`), `getTelegramNotificationAdapter` (mock fuera de producción) y `createMockTelegramNotificationAdapter` (design decisiones 5 y 6).
- [x] 2.2 Crear `src/features/notifications/telegram-message-renderer.ts` con `renderNewReservationTelegramMessage`, reutilizando el formato de fechas y CLP de los correos y mostrando la creación en `America/Santiago` (design decisión 4).

## 3. Outbox y entrega

- [x] 3.1 Agregar el tipo `reservation_confirmed_admin_telegram` y escribirlo en `writeReservationConfirmed` del outbox mock y del writer Drizzle, con clave idempotente `reservation:<id>:admin:telegram`, solo cuando Telegram está configurado (design decisiones 1 y 3).
- [x] 3.2 Hacer que `createNotificationDeliveryWorker` entregue ese tipo por el adaptador de Telegram con la misma política de reclamo, reintento y traza, y que falle como permanente sin adaptador o sin datos (design decisión 2).
- [x] 3.3 Agregar `getReservationTelegramData` a las fuentes de datos mock y de producción, leyendo la reserva persistida.
- [x] 3.4 Incluir el tipo en `getServerScheduledOutboxProcessor` y pasar el adaptador de Telegram en las composiciones mock y producción.

## 4. Verificación

- [x] 4.1 `tests/telegram-reservation-alert.test.ts`: configuración opcional, intent encolado una sola vez y solo con Telegram configurado, contenido del mensaje (fecha de creación, entrada, salida, nombre, correo, valor por noche × noches = subtotal, cargos, total), ausencia de teléfono y referencias de pago, entrega junto a los correos, reintento ante 429 sin afectar los correos, fallo permanente sin adaptador, llamada al Bot API y errores sin token.
- [x] 4.2 Ejecutar `npm run typecheck`, `npm run lint`, la suite unitaria y `npm run build:test`. Fallan 8 pruebas preexistentes en `tests/availability-results.test.ts`, `tests/availability-search.test.ts` y `tests/prebooking-review-controller.test.tsx`, que fallan igual en `dev` sin este cambio.
- [ ] 4.3 Ejecutar `openspec validate --change notify-website-reservations-on-telegram --strict` (el CLI de OpenSpec no está instalado en este entorno).
- [ ] 4.4 Prueba manual en producción una vez configuradas las variables: crear una reserva web y confirmar que llegan el correo y el aviso.
