## 1. Intent y entrega

- [x] 1.1 Agregar el tipo `company_quotation_admin_telegram` y escribirlo en `writeCompanyQuotationRequested` del outbox mock y del writer Drizzle, con clave `company-quotation:<id>:admin:telegram`, solo cuando Telegram está configurado (design decisión 1).
- [x] 1.2 Agregar `renderCompanyQuotationTelegramMessage` en `src/features/notifications/telegram-message-renderer.ts` (design decisión 3).
- [x] 1.3 Hacer que el camino de Telegram del worker reconozca el nuevo tipo y lea la cotización con `getCompanyQuotationEmailData`, fallando como permanente si no puede leerla (design decisión 2).
- [x] 1.4 Incluir el tipo en `getServerScheduledOutboxProcessor` y su etiqueta en el detalle de cotización del panel (design decisión 4).

## 2. Verificación

- [x] 2.1 `tests/telegram-company-quotation-alert.test.ts`: intent solo con Telegram configurado y una sola vez ante reintentos, contenido del mensaje (fecha de solicitud, contacto, fechas, líneas, desayuno, total), sin teléfono ni mensaje libre, entrega junto a los dos correos y fallo permanente si la cotización no se puede leer.
- [x] 2.2 Ejecutar `npm run typecheck`, `npm run lint`, la suite unitaria y `npm run build:test`.
- [ ] 2.3 Ejecutar `openspec validate --change notify-company-quotations-on-telegram --strict` (el CLI de OpenSpec no está instalado en este entorno).
- [ ] 2.4 Prueba en la vista previa: enviar una cotización y confirmar que llegan los correos y el aviso.
