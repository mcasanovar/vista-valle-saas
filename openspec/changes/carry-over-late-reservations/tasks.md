## 1. Datos y dominio

- [x] 1.1 Regla de los ingresos con reservas que pasan de un período a otro, en `cash-flow.ts` (decisión 4).
- [x] 1.2 Tabla `cash_flow_carryovers`, migración `0023_cash_flow_carryovers` y RLS (decisión 1).
- [x] 1.3 Repositorio mock y Drizzle: listar, pasar al mes siguiente y deshacer (decisiones 1 y 2).

## 2. Presentación

- [x] 2.1 Página «Pasar al mes siguiente» en Reservas, con cambio de mes (decisión 5).
- [x] 2.2 Remanente y reservas que pasan en el flujo de caja del mes y del año.

## 3. Verificación

- [x] 3.1 Pruebas de reglas, acción, página y flujo de caja, e integración con PostgreSQL local.
- [x] 3.2 Ejecutar `npm run typecheck`, `npm run lint`, `npm run test:unit` y `npm run build:test`.
  - `typecheck` y `build:test` correctos. `lint`: los mismos 31 errores que `dev`, todos previos. `test:unit`: fallan las mismas 8 que en `dev` (disponibilidad y pre-reserva).
- [ ] 3.3 Ejecutar `openspec validate --change carry-over-late-reservations --strict`.
- [ ] 3.4 Aplicar `0023_cash_flow_carryovers` en la base de producción, con la aprobación del administrador.
- [ ] 3.5 Prueba del administrador en la vista previa.
