## 1. Presentación

- [x] 1.1 `reservation-total.tsx`: total con IVA, neto e IVA cuando hay factura, y solo el total cuando no.
- [x] 1.2 Usar la celda en el listado de reservas.
- [x] 1.3 Revalidar el listado y el resumen al guardar o quitar la factura.

## 2. Verificación

- [x] 2.1 Pruebas del listado, del detalle y de la acción de factura.
- [ ] 2.2 Ejecutar `npm run typecheck`, `npm run lint`, `npm run test:unit` y `npm run build:test`.
- [ ] 2.3 Ejecutar `openspec validate --change show-invoice-amounts-in-reservations --strict`.
- [ ] 2.4 Prueba en la vista previa: agregar factura a una reserva y revisar detalle y listado.
