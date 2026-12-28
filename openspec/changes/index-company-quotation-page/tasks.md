## 1. Indexar la cotización para empresas

- [x] 1.1 Quitar `robots: { index: false }` de `app/cotizacion-empresa/page.tsx`, conservando su URL canónica.
- [x] 1.2 Cubrir en `tests/seo.test.ts` que la página no declare `noindex` y mantenga la canónica `/cotizacion-empresa`.

## 2. Verificación

- [x] 2.1 Ejecutar `npm run lint`, `npm run typecheck`, `npm run test:unit` y `npm run build:test`.
  - `typecheck`, `lint` (0 errores, 3 avisos preexistentes) y `build:test` correctos. `test:unit`: 1180 pasan, 20 omitidas y 8 fallan, las mismas 8 que fallan en `dev` (disponibilidad y pre-reserva).
- [ ] 2.2 Tras desplegar a producción, comprobar que `/cotizacion-empresa` responde `index, follow` y solicitar su indexación en Search Console.
