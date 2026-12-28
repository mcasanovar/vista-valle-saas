## Why

`/cotizacion-empresa` es una página pública: está en la navegación del sitio y en `sitemap.xml`, pero declara `robots: noindex`. Google Search Console avisó el 27 de diciembre de 2026 que hay páginas del sitio excluidas por una etiqueta `noindex`, y un sitemap que ofrece una página que a la vez pide no indexarse es contradictorio. El cambio `improve-local-seo-illapel` la dejó así a propósito; el dueño decidió ahora que aparezca en Google, porque puede atraer empresas que buscan alojamiento en Illapel.

## What Changes

- `/cotizacion-empresa` deja de declarar `noindex` y hereda `index, follow` de los metadatos públicos.
- Las rutas transaccionales (`/disponibilidad`, `/pre-reserva`, `/reservar/*`, `/reserva/[publicId]`) siguen con `noindex`.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `public-lodging-site`: la cotización para empresas pasa a ser una ruta pública indexable.

## Impact

- `app/cotizacion-empresa/page.tsx`: se elimina la directiva `robots`.
- `tests/seo.test.ts`: cubre que la página sea indexable y conserve su URL canónica.
- Externo al repositorio: tras el despliegue conviene solicitar la indexación de la ruta en Search Console.
