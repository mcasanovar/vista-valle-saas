## ADDED Requirements

### Requirement: Flujo de caja del período
El sistema SHALL mostrar en el resumen el flujo de caja del período seleccionado, de arriba hacia abajo: ingresos, gastos variables, gastos fijos, utilidad operacional, gastos financieros, utilidad después de créditos, IVA y utilidad neta. Los ingresos SHALL ser el total ganado del período y el IVA SHALL ser el IVA del mismo período.

#### Scenario: Mes con todos sus gastos
- **WHEN** un mes tiene 2.000.000 de ingresos, 250.000 de gastos variables, 750.000 de gastos fijos, 500.000 de cuotas y 100.000 de IVA
- **THEN** el sistema muestra una utilidad operacional de 1.000.000, una utilidad después de créditos de 500.000 y una utilidad neta de 400.000

#### Scenario: Mes sin gastos fijos ni variables
- **WHEN** el mes no tiene gastos fijos ni variables, aunque tenga cuotas
- **THEN** el sistema avisa que faltan esos gastos y deja sin valor las utilidades y los márgenes

#### Scenario: Gastos no disponibles
- **WHEN** el sistema no puede leer los gastos
- **THEN** el resto del resumen se muestra igual y el flujo de caja avisa que no pudo cargarlos, sin mostrar utilidades

### Requirement: Márgenes del período
El sistema SHALL mostrar al final del flujo de caja el margen operacional y el margen después de créditos, cada uno como su utilidad dividida por los ingresos del período.

#### Scenario: Margen positivo
- **WHEN** entran 2.000.000 y la utilidad después de créditos es 500.000
- **THEN** el margen después de créditos es 25 % y el sistema indica que el negocio fue rentable

#### Scenario: Margen bajo cero
- **WHEN** los gastos y las cuotas superan los ingresos
- **THEN** el margen es negativo y el sistema indica que se gastó más de lo que entró

#### Scenario: Período sin ingresos
- **WHEN** el período no tiene ingresos
- **THEN** los márgenes quedan sin valor

### Requirement: Flujo de caja del año completo
Con «Año completo» seleccionado, el sistema SHALL sumar los gastos de los meses del año y calcular los márgenes sobre los totales del año. Cada cuota SHALL contarse una vez por cada mes que cubre, hasta el mes en curso. El sistema SHALL nombrar los meses, hasta el mes en curso, que no tienen gastos fijos ni variables.

#### Scenario: Año con meses incompletos
- **WHEN** a dos meses del año les faltan los gastos fijos y variables
- **THEN** el sistema muestra los totales del año, nombra esos dos meses y advierte que el margen no es definitivo

### Requirement: Ingreso manual de gastos
El administrador SHALL poder agregar, editar y eliminar gastos variables y fijos en cualquier mes, pasado o futuro, indicando concepto, monto en pesos enteros y mes. Cada gasto SHALL aparecer bajo su grupo y contar solo en su mes.

#### Scenario: Agregar un gasto a un mes anterior
- **WHEN** el administrador abre un mes anterior y agrega un gasto fijo
- **THEN** el gasto aparece bajo «Gastos fijos» de ese mes y el flujo se recalcula sin recargar el resumen

#### Scenario: Datos inválidos
- **WHEN** falta el concepto, el monto no es un entero positivo o el mes no es válido
- **THEN** el sistema no guarda el gasto y explica el motivo

#### Scenario: Persona no autorizada
- **WHEN** alguien sin sesión de administrador intenta agregar, editar, eliminar o copiar gastos
- **THEN** el sistema rechaza la operación sin escribir nada

### Requirement: Cuotas de créditos
El administrador SHALL ingresar cada cuota una vez, con el mes desde el que se paga, y el sistema SHALL contarla en todos los meses desde ese. Editarla o eliminarla SHALL valer desde el mes que se está viendo, sin cambiar los anteriores.

#### Scenario: Cambiar el monto
- **WHEN** una cuota se paga desde enero y el administrador cambia su monto viendo junio
- **THEN** de enero a mayo conserva el monto anterior y desde junio vale el nuevo

#### Scenario: Terminar de pagar
- **WHEN** el administrador elimina en junio una cuota que se paga desde enero
- **THEN** la cuota deja de contar desde junio y sigue en los meses anteriores

### Requirement: Copiar los gastos fijos del mes anterior
El sistema SHALL ofrecer copiar al mes que se está viendo los gastos fijos del mes anterior que todavía no están en él.

#### Scenario: Copiar dos veces
- **WHEN** el administrador copia los gastos fijos y vuelve a copiarlos, aunque antes haya cambiado su monto o concepto
- **THEN** el sistema no agrega duplicados y avisa que ya están en el mes

#### Scenario: Mes anterior sin gastos fijos
- **WHEN** el mes anterior no tiene gastos fijos
- **THEN** el sistema lo avisa y no cambia nada
