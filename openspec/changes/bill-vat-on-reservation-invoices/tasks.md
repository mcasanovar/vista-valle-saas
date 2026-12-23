## 1. Cálculo y pagos

- [x] 1.1 `invoice-amounts.ts` con el 19 % sobre el neto (design decisiones 1 y 2).
- [x] 1.2 Pago pendiente con IVA al crear una reserva con factura (repositorios mock y Drizzle).
- [x] 1.3 Conciliar el saldo al agregar o quitar la factura y en las ediciones de estadía, valor por noche y origen (design decisión 3).

## 2. Presentación

- [x] 2.1 Detalle administrativo, formulario de factura y reserva manual.
- [x] 2.2 Pre-reserva, confirmación pública, correos y Telegram.
- [x] 2.3 Total de IVA del periodo en el resumen del panel (design decisión 4).

## 3. Verificación

- [x] 3.1 `tests/invoice-vat.test.ts`.
- [x] 3.2 Ejecutar `npm run typecheck`, `npm run lint`, la suite unitaria y `npm run build:test` (8 pruebas de disponibilidad y pre-reserva ya fallan en `dev`).
- [ ] 3.3 Ejecutar `openspec validate --change bill-vat-on-reservation-invoices --strict`.
- [ ] 3.4 Prueba en la vista previa: agregar factura a una reserva y revisar detalle y resumen.
