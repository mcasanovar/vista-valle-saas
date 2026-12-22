## ADDED Requirements

### Requirement: Aviso administrativo por Telegram
El sistema SHALL encolar un aviso administrativo por Telegram cuando se confirme una nueva reserva originada en el sitio web, siempre que el bot y el chat de destino estén configurados. El aviso SHALL indicar el código de reserva, la fecha y hora en que se hizo en `America/Santiago`, las fechas de entrada y salida, el nombre y el correo del huésped, cada habitación con su valor por noche, la cantidad de noches y su subtotal, y el total de la reserva. El aviso SHALL entregarse con las mismas garantías de entrega desacoplada, intento inmediato y trazabilidad que los correos, y su fallo NO SHALL afectar la reserva ni la entrega de los correos.

#### Scenario: Reserva web con Telegram configurado
- **WHEN** una reserva web queda confirmada y el bot y el chat de Telegram están configurados
- **THEN** el sistema encola, junto a los correos de confirmación, un único aviso dirigido a ese chat y lo intenta entregar justo después de responder

#### Scenario: Telegram sin configurar
- **WHEN** una reserva web queda confirmada y falta el token del bot o el chat de destino
- **THEN** el sistema no encola aviso de Telegram y los correos se encolan y entregan igual que antes

#### Scenario: Reserva ingresada desde el panel
- **WHEN** un administrador crea una reserva con cualquier origen distinto del sitio web
- **THEN** el sistema no encola aviso de Telegram

#### Scenario: Contenido del aviso
- **WHEN** se entrega el aviso de una reserva con varias habitaciones
- **THEN** el mensaje muestra por cada habitación su valor por noche, las noches y el subtotal, y el total de la reserva, sin teléfono, datos de facturación ni referencias de pago

#### Scenario: Telegram temporalmente caído
- **WHEN** Telegram responde con límite de tasa o con un error del servicio
- **THEN** el aviso queda reintentable, los correos de la misma reserva se entregan y la reserva mantiene su estado

#### Scenario: Telegram rechaza el envío
- **WHEN** Telegram rechaza el envío por credenciales o chat inválidos
- **THEN** el aviso queda fallido sin reintento, con un código de error que no contiene el token
