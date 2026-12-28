## ADDED Requirements

### Requirement: Creación de cupones en el panel
El sistema SHALL permitir a un administrador crear un cupón de porcentaje entre 1 y 100 o de monto fijo positivo, de un solo uso, con vencimiento no posterior a un año desde su creación, y SHALL listar los cupones con su estado.

#### Scenario: Vencimiento sobre el tope
- **WHEN** el administrador indica un vencimiento a más de un año
- **THEN** el sistema rechaza el cupón

### Requirement: Página del cupón
El sistema SHALL mostrar cada cupón en `/cupon/<código>` con su descuento, código, vencimiento y estado, sin indexación por buscadores.

#### Scenario: Cupón ya usado
- **WHEN** alguien abre un cupón usado
- **THEN** la página lo marca como usado y no ofrece reservar

### Requirement: Uso único
El sistema SHALL dejar el cupón tomado al crear la reserva o la retención, SHALL marcarlo usado al registrarse el pago y SHALL liberarlo si la reserva no pagada se cancela o queda como «no se presentó», o si la retención termina sin pago.

#### Scenario: Dos reservas con el mismo código
- **WHEN** un cupón tomado se ingresa en otra reserva
- **THEN** el sistema rechaza la segunda

#### Scenario: Cancelación antes de pagar
- **WHEN** se cancela una reserva con cupón y pago pendiente
- **THEN** el cupón vuelve a estar disponible

### Requirement: Cupones no falsificables
El sistema SHALL generar códigos aleatorios no adivinables, SHALL calcular el descuento solo con los datos guardados y NO SHALL aceptar valores de descuento enviados por el navegador.

#### Scenario: Peticiones simultáneas
- **WHEN** dos reservas intentan tomar el mismo cupón a la vez
- **THEN** solo una se crea con el descuento

#### Scenario: Código inventado
- **WHEN** se ingresa un código que no existe
- **THEN** el sistema lo rechaza sin aplicar descuento

### Requirement: Aviso de no compartir
La página de un cupón disponible SHALL advertir que es de uso único y recomendar no compartir el enlace, porque otra persona podría utilizarlo antes. El cupón NO SHALL quedar amarrado a un correo.

#### Scenario: Cupón disponible
- **WHEN** alguien abre un cupón disponible
- **THEN** ve el aviso de no compartir el link

### Requirement: Pago en línea abandonado o rechazado
El sistema SHALL liberar la habitación y el cupón cuando el pago en línea es rechazado o el huésped vuelve a la página sin pagar, y NO SHALL liberarlos mientras el proveedor informe un pago aprobado o pendiente. Antes de liberar SHALL cerrar el checkout para que no se pueda pagar después. Si el huésped no vuelve, la retención vence sola.

#### Scenario: El huésped vuelve sin pagar
- **WHEN** vuelve desde Mercado Pago o Fintoc sin un pago aprobado ni pendiente
- **THEN** la habitación y el cupón quedan disponibles

#### Scenario: Pago en proceso
- **WHEN** el proveedor informa un pago pendiente o aprobado
- **THEN** la retención y el cupón se conservan
