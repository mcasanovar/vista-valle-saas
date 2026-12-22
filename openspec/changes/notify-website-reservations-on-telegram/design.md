## Contexto

Una reserva web confirmada escribe sus intents de notificación dentro de la transacción que la crea (`writeReservationConfirmed`), tanto en pago al llegar como en la confirmación de pago online, y solo cuando el origen es `website` (predicado de `limit-reservation-emails-to-website-bookings`). Después de responder, `deliverNotificationsAfterResponse` intenta entregar exactamente esos intents; lo que no salga lo reintenta el procesador programado del outbox (`/api/internal/outbox/process`), que dispara un programador externo al repositorio.

## Decisiones

### 1. Un intent más en el mismo outbox, no un envío directo

El aviso se modela como un intent `reservation_confirmed_admin_telegram` escrito junto a los correos. Así hereda sin código nuevo la persistencia previa al envío, la idempotencia, el intento inmediato después de responder y los reintentos del programador externo, y un fallo de Telegram queda registrado sin tocar la reserva. Llamar a Telegram en línea desde la creación de la reserva se descarta: acoplaría la respuesta al huésped a un proveedor externo y no tendría reintentos. Tampoco hace falta un cron nuevo: el programador que ya procesa el outbox procesa también este tipo.

### 2. El worker elige el adaptador por tipo de intent

`createNotificationDeliveryWorker` recibe un adaptador de Telegram opcional como último parámetro. Tras reclamar el intent, el tipo decide si va por Resend o por Telegram; reclamo, clasificación de fallos, backoff exponencial y registro de entregas son los mismos. Un worker separado con su propio outbox filtrado se descarta porque duplicaría la composición mock y producción, y el outbox mock no filtra por tipo. Sin adaptador, o sin fuente de datos de Telegram, el intent falla como permanente en vez de caer por error en el camino del correo.

### 3. Canal opcional por configuración

El intent se escribe solo si `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` existen (`getTelegramNotificationSettings`). El chat id queda como `recipient` del intent, igual que el correo en los demás tipos, para la trazabilidad. Las variables no se validan con formato al arrancar: un valor equivocado solo debe hacer fallar el aviso, nunca impedir que la aplicación inicie. Valores vacíos se leen como ausentes.

### 4. Datos del aviso desde la reserva persistida

`getReservationTelegramData` lee la reserva por id, igual que los correos, y nunca el payload del intent. Cada línea informa el valor por noche congelado (`nightlyPriceClp`), las noches y el subtotal de la línea; si la línea tiene cargos adicionales los nombra para que la cuenta cuadre. La reserva guarda un solo valor por noche por habitación, no tarifas por fecha, y el aviso no las inventa. La fecha y hora de creación se muestra en `America/Santiago`.

### 5. Texto plano y contenido acotado

El mensaje se envía sin `parse_mode`, así un nombre con `*`, `_` o `<` no rompe el formato ni se interpreta como markup. Incluye el correo del huésped porque el administrador lo pidió explícitamente; quedan fuera teléfono, datos de facturación y referencias de pago. El token solo viaja en la URL de la llamada; los errores se reducen a un código seguro (`delivery_transient` / `delivery_permanent`) sin token ni cuerpo de respuesta.

### 6. Clasificación de fallos

429 y 5xx son transitorios (límite de tasa o caída del servicio) y se reintentan; cualquier otro 4xx (token revocado, bot fuera del chat) es permanente. Un error de red se trata como transitorio.

## Riesgos

- Si el programador externo del outbox deja de correr, un aviso cuyo intento inmediato falle no se reintenta; es el mismo riesgo que ya tienen los correos.
- Una reserva creada antes de configurar las variables no genera aviso retroactivo.
