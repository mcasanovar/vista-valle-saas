## ADDED Requirements

### Requirement: Aviso de cotización empresarial por Telegram
El sistema SHALL encolar un aviso administrativo por Telegram cuando acepte una solicitud de cotización empresarial, siempre que el bot y el chat de destino estén configurados. El aviso SHALL indicar la fecha y hora de la solicitud en `America/Santiago`, la empresa, el contacto y su correo, las fechas de entrada y salida, las personas, si requiere estacionamiento, cada línea con su cantidad, valor por noche, noches y subtotal, el desayuno si se solicitó, y el total estimado, y SHALL aclarar que no es una reserva confirmada. El aviso SHALL entregarse con las mismas garantías que los correos de la cotización, y su fallo NO SHALL afectar la cotización ni sus correos.

#### Scenario: Cotización con Telegram configurado
- **WHEN** se acepta una solicitud de cotización y el bot y el chat de Telegram están configurados
- **THEN** el sistema encola, junto a los correos al cliente y a la administración, un único aviso dirigido a ese chat

#### Scenario: Telegram sin configurar
- **WHEN** se acepta una solicitud de cotización y falta el token del bot o el chat de destino
- **THEN** el sistema no encola aviso de Telegram y los dos correos se encolan igual que antes

#### Scenario: Reintento idempotente de la solicitud
- **WHEN** la misma solicitud de cotización se reenvía con la misma clave de idempotencia
- **THEN** el sistema no encola un segundo aviso de Telegram

#### Scenario: Contenido del aviso
- **WHEN** se entrega el aviso de una cotización con desayuno
- **THEN** el mensaje muestra cada línea con cantidad, valor por noche, noches y subtotal, el desayuno con su cantidad, valor unitario, noches y subtotal, y el total estimado, sin el teléfono ni el mensaje libre del solicitante
