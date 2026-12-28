## 1. Datos y dominio

- [x] 1.1 Reglas puras en `src/features/coupons/coupon.ts` (design decisiones 1 y 4).
- [x] 1.2 Tabla `coupons`, migración `0020_discount_coupons` y RLS (design decisiones 2 y 7).
- [x] 1.3 Tomar, usar y liberar en repositorios mock y Drizzle (design decisiones 3, 5 y 6).

## 2. Presentación

- [x] 2.1 Sección «Cupones» del panel.
- [x] 2.2 Página del cupón e imagen de vista previa.
- [x] 2.3 Campo de cupón en la pre-reserva, confirmación, detalle administrativo, correos y Telegram.
- [x] 2.4 Cupón visible en la lista, el detalle y el resumen del panel, con historial en `reservation_coupons`.

## 3. Verificación

- [x] 3.1 `tests/discount-coupons.test.ts`.
- [ ] 3.2 Ejecutar `npm run typecheck`, `npm run lint`, la suite unitaria y `npm run build:test` (8 pruebas de disponibilidad y pre-reserva ya fallan en `dev`).
- [ ] 3.3 Ejecutar `openspec validate --change add-discount-coupons --strict`.
- [ ] 3.4 Aplicar la migración y probar en la vista previa.
- [x] 3.5 Liberar habitación y cupón cuando el pago en línea falla o se abandona (webhook, vuelta a la página y botón atrás).
