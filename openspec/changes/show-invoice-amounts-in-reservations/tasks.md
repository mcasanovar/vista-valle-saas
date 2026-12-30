## 1. Presentación

- [x] 1.1 `reservation-total.tsx`: total con IVA, neto e IVA cuando hay factura, y solo el total cuando no.
- [x] 1.2 Usar la celda en el listado de reservas.
- [x] 1.3 Revalidar el listado y el resumen al guardar o quitar la factura.

## 2. Total ganado y cobro

- [x] 2.1 Sumar a los pagos aprobados el IVA que todavía no incluyen, en la consulta y en su equivalente mock.
- [x] 2.2 Mostrar ese total en «Total ganado».
- [x] 2.3 El monto del formulario de cobro sigue al saldo pendiente al agregar o quitar la factura.

## 3. Verificación

- [x] 3.1 Pruebas del listado, del detalle, de la acción de factura, del total ganado y del cobro.
- [ ] 3.2 Ejecutar `npm run typecheck`, `npm run lint`, `npm run test:unit` y `npm run build:test`.
- [ ] 3.3 Ejecutar `openspec validate --change show-invoice-amounts-in-reservations --strict`.
- [ ] 3.4 Prueba en la vista previa: agregar factura a una reserva y revisar detalle, listado, monto del cobro y resumen.
