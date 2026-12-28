## ADDED Requirements

### Requirement: Cotización para empresas indexable
El sistema SHALL permitir que los buscadores indexen la página pública de cotización para empresas, con su URL canónica `/cotizacion-empresa`, y SHALL mantenerla en el sitemap.

#### Scenario: Rastreo de la cotización para empresas
- **WHEN** un buscador rastrea `/cotizacion-empresa`
- **THEN** la respuesta no declara `noindex` y declara como canónica `/cotizacion-empresa`
