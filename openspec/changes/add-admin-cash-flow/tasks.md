## 1. Datos y dominio

- [x] 1.1 Reglas puras del flujo, los márgenes y la validación en `cash-flow.ts` (decisiones 1, 5 y 6).
- [x] 1.2 Tabla `cash_flow_expenses`, migración `0021_cash_flow_expenses` y RLS (decisiones 2 y 8).
- [x] 1.3 Repositorio mock y Drizzle: agregar, editar, eliminar y copiar (decisiones 3 y 4).

## 2. Presentación

- [x] 2.1 Cargar los gastos junto con el resumen, sin depender de ellos (decisión 7).
- [x] 2.2 Flujo de caja del mes y del año bajo «Reservas recientes».
- [x] 2.3 Formularios de gastos, eliminación con confirmación y «Copiar del mes anterior».

- [x] 2.4 IVA del mes anterior, editable a mano por mes, con migración `0022_cash_flow_vat_amounts` (decisión 9).

## 3. Verificación

- [x] 3.1 Pruebas de reglas, repositorio, acciones y pantalla, e integración con PostgreSQL local.
- [x] 3.2 Ejecutar `npm run typecheck`, `npm run lint`, `npm run test:unit` y `npm run build:test`.
  - `typecheck` y `build:test` correctos. `lint`: los mismos 31 errores que `dev`, todos previos. `test:unit`: 1246 pasan, 21 omitidas y 8 fallan, las mismas 8 que en `dev` (disponibilidad y pre-reserva).
- [ ] 3.3 Ejecutar `openspec validate --change add-admin-cash-flow --strict`.
- [x] 3.4 Aplicar `0021_cash_flow_expenses` en la base de producción, con la aprobación del administrador (30 de diciembre).
- [ ] 3.6 Aplicar `0022_cash_flow_vat_amounts` en la base de producción, con la aprobación del administrador.
- [ ] 3.5 Prueba del administrador en la vista previa.
