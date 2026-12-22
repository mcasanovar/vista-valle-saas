## Contexto

El canal de Telegram ya existe: adaptador, configuración opcional y entrega por el outbox (`notify-website-reservations-on-telegram`). Una cotización aceptada escribe sus intents en `writeCompanyQuotationRequested`, dentro de la transacción que la persiste en producción, y la ruta intenta entregar esos intents después de responder.

## Decisiones

### 1. Mismo patrón que el aviso de reservas

El aviso es un intent `company_quotation_admin_telegram` escrito junto a los dos correos, con clave idempotente `company-quotation:<id>:admin:telegram` y el chat id como destinatario. Hereda la entrega inmediata después de responder, los reintentos del procesador programado y la traza, sin cron ni variables nuevas.

### 2. Los datos salen de la misma fuente que el correo

El worker lee la cotización con `getCompanyQuotationEmailData`, que ya devuelve el registro persistido. No hace falta una fuente nueva: a diferencia de la reserva, la cotización guarda en sus líneas todo lo que el aviso necesita (cantidad, valor por noche, noches y subtotal) y el desayuno con su valor unitario.

### 3. Contenido alineado con lo que el administrador pidió para reservas

El aviso nombra a quién contactar (empresa, contacto, correo), las fechas, el detalle de cada línea y el total, y aclara que no es una reserva. El teléfono y el mensaje libre quedan solo en el correo administrativo: el mensaje puede ser largo y el teléfono no estaba en lo pedido para reservas.

### 4. Estado de entrega en el panel

El estado de entrega de una cotización en el panel considera todos sus intents. Un aviso de Telegram fallido cuenta igual que hoy cuenta un correo administrativo fallido, porque ambos son alertas a la administración. El detalle lo muestra con la etiqueta «Aviso por Telegram».
