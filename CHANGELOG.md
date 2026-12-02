# Changelog

Versionado semántico informal: patch para correcciones, minor para
nuevas funcionalidades (sección 17.2 de la especificación funcional).

## [0.31.0] — Recepción: filtros e ingreso con o sin IVA

### Agregado
- Recepción de mercadería: filtros por texto (código, factura, orden, proveedor o producto), proveedor,
  depósito, pago (contado, crédito, con saldo, pagado), estado (vigentes/anuladas) y rango de fechas,
  con botón "Limpiar filtros" y el total de las recepciones vigentes que se ven. Ahora se cargan las últimas 400.
- Nueva recepción: se elige si los costos de la factura se cargan con IVA incluido o sin IVA.
  Si es sin IVA, el sistema suma el IVA de cada producto (10 %, 5 % o exenta) y muestra el costo con IVA de cada línea,
  el subtotal sin IVA, el IVA y el total.
- Siempre se guarda el costo CON IVA: ese costo actualiza el costo del producto y recalcula los precios de venta
  con la política de precios (cliente final con IVA, revendedores sin IVA). Los precios ajustados a mano se conservan.
- La recepción guarda el desglose (sin IVA, IVA, total) y lo cargado originalmente; el detalle lo muestra.
- Con una orden de compra el ingreso es con IVA (los costos de la orden ya lo incluyen).
- Solo cambia app.js y firebase-config.js; no cambia firestore.rules.

## [0.30.0] — IVA discriminado en ventas a revendedores

### Agregado
- Punto de venta: cuando el cliente es revendedor (minorista o mayorista) se avisa que el precio es
  sin IVA y que el total no incluye IVA; cada línea lo indica.
- Las ventas guardan por ítem si el precio es sin IVA. En la liquidación, esos ítems no generan IVA:
  aparecen aparte como "Sin IVA (revendedor)".
- Ticket, detalle de la venta y comprobante A4 muestran el monto sin IVA (el comprobante A4 agrega la columna
  "Sin IVA" solo cuando la venta tiene ítems de revendedor). La nota de crédito de una venta así también lo indica.
- Las ventas anteriores no cambian (siguen calculadas con IVA incluido).
- Solo cambia app.js y firebase-config.js; no cambia firestore.rules.

## [0.29.0] — Revendedores sin IVA

### Cambiado
- Política de precios: el IVA se agrega solo al precio del cliente final. Los revendedores
  (minorista y mayorista) pagan sin IVA: al costo de compra se le descuenta el IVA del producto
  (10 %, 5 % o exenta) y luego se aplican solo los gastos fijos y el margen estipulado.
- Cliente final: sin cambios (costo con IVA + gastos fijos + margen).
- El ejemplo del cálculo muestra el costo a usar por tipo de cliente y permite elegir la tasa de IVA.
- En el producto, el precio de revendedores se rotula "sin IVA" y el margen efectivo de un precio
  ajustado a mano se calcula sobre la base correcta.
- Después de subir esta versión: Seguridad → Política de precios → "Guardar y recalcular todos los precios".
  Los precios ajustados a mano se conservan.
- Solo cambia app.js y firebase-config.js; no cambia firestore.rules.

## [0.28.1] — Las tablas entran en pantalla

### Corregido
- Informe de stock y el resto de las tablas del sistema: los textos largos
  (nombres de producto, condiciones de pago, observaciones) ahora se parten
  en varias líneas en lugar de ensanchar la tabla, así las columnas de
  números (stock, costo, valor) entran en la pantalla sin cortarse.
- Los números, fechas y códigos siguen en una sola línea.
- Encabezados que se parten en dos líneas y espaciado lateral más justo.
- La lista de Productos (15 columnas) sigue pudiendo desplazarse de costado; la columna de botones queda fija.
- Solo cambian app.js y styles.css; no cambia firestore.rules.

## [0.28.0] — Rediseño visual con la paleta del logo

### Cambiado (solo apariencia; la lógica no se toca)
- Paleta tomada del logo de L'acour de France: verde noche (#023232) y
  oro (#BDA270). Botones y acentos en verde profundo; el oro se reserva
  para el elemento activo del menú, el foco del teclado y detalles.
- Tipografía: Jost (geométrica, como el logotipo) para títulos y cifras;
  Inter para los datos, con números tabulares en tablas e indicadores.
- Jerarquía y espaciado: títulos de página más grandes, más aire en
  tarjetas, tablas, ventanas y formularios; tarjetas con esquinas
  redondeadas y sombras suaves.
- Microinteracciones: botones que se elevan y se hunden al presionar,
  tarjetas de módulo con elevación, filas de tabla con resaltado, campos
  con halo dorado al enfocarse, ventanas y avisos con entrada suave y menú
  lateral con indicador dorado.
- Se respeta la preferencia del sistema de reducir animaciones.
- Cambian styles.css e index.html (fuente Jost); no cambia firestore.rules.

## [0.27.2] — Botones siempre visibles en las tablas

### Corregido
- En todas las páginas con tablas anchas (Recepción de mercadería,
  Productos, Ventas, etc.) los botones de la última columna (Ver, Editar,
  Anular, Imprimir...) quedaban cortados y había que desplazar la tabla.
  Ahora esa columna queda fija a la derecha y siempre se ve.
- Celdas un poco más compactas en pantallas medianas para que entren más
  columnas.
- Solo cambia styles.css; no cambia firestore.rules.

## [0.27.1] — Anular cobros de ventas ya anuladas

### Corregido
- Cuentas a cobrar: un cobro cuya venta ya estaba anulada no se podía
  anular ("ya no se puede anular desde acá"). Ahora se puede: se revierte
  el dinero cobrado (movimiento financiero y, si hubo, bancario) y se
  marca el cobro como anulado. La venta anulada no recupera deuda ni se
  modifica el saldo del cliente por ella.
- Si el cobro incluía ventas vigentes y anuladas, solo las vigentes
  recuperan su saldo pendiente.
- No cambia firestore.rules.

## [0.27.0] — Anulación de recepciones de mercadería

### Agregado
- Compras → Recepción de mercadería: botón "Anular" (en la lista y en el
  detalle) con motivo obligatorio. La recepción queda marcada como
  anulada y no se borra.
- Al anular: se saca del depósito la mercadería que había ingresado
  (movimiento de egreso "Anulación de recepción RC-..."), se restituye el
  costo anterior del producto con sus precios automáticos (solo si esta
  era la última compra de ese producto) y, si venía de una orden de
  compra, la orden vuelve a Pendiente o Parcial.
- No se puede anular si la mercadería ya salió del depósito (venta,
  traslado, salida) ni si la factura a crédito ya tiene pagos aplicados
  (primero hay que anular esos pagos).
- Permiso nuevo `compras.anular_recepcion` (administrador y gerencia).
- Las recepciones anuladas no cuentan en el informe de compras ni en
  cuentas a pagar.
- Reglas de Firestore: nueva vía de actualización de `recepciones`
  (**hay que volver a publicar firestore.rules**).

### Limitaciones conocidas
- Si el producto no tiene una compra anterior registrada, el costo no se
  modifica al anular.

## [0.26.0] — Toma de inventario físico

### Agregado
- Stock → Toma de inventario: se crea una planilla por depósito (con
  filtro opcional por marca y categoría, INV-000001...), se imprime la
  planilla de conteo en A4 y se carga el conteo físico (con opción de
  conteo a ciegas). El conteo se puede guardar y continuar después.
- Al aprobarlo, el sistema compara contra el stock vigente del depósito,
  ajusta las diferencias y registra un movimiento de tipo Ajuste por
  producto (faltante o sobrante). Los productos sin conteo no se tocan.
- Acta de inventario en A4 para el legajo, con diferencias valorizadas
  al costo y espacio para firmas.
- Movimientos de stock: el botón "Ver" también abre la toma de inventario.
- Permiso nuevo `stock.cerrar_inventario` (administrador y gerencia). El
  rol Depósito puede contar y guardar, pero no aprobar el ajuste.
- Reglas de Firestore: colección `inventarios` (**hay que volver a
  publicar firestore.rules**).

### Limitaciones conocidas
- Un inventario cerrado no se puede anular; una corrección se hace con
  otra toma de inventario.
- Un cierre admite hasta 220 ajustes: si hay más, se divide por marca o
  categoría.

## [0.25.3] — Corrección: el costo de compra ya incluye IVA

### Corregido
- Precios automáticos: el costo cargado en las compras ya incluye el
  IVA, así que el precio ahora es costo × (1 + gastos fijos) × (1 + margen),
  sin sumar el IVA otra vez (antes los precios salían un 10 % más altos).
- El margen que se muestra al ajustar un precio a mano se calcula con la
  misma base.
- Textos: el costo se rotula "con IVA" (formulario de producto, política
  de precios y exportación de Productos).

### Importante
- Después de actualizar, entrar a Configuración → Política de precios y
  usar "Guardar y recalcular todos los precios" para corregir los precios ya calculados.
  Los precios ajustados a mano no se tocan.

## [0.25.2] — Ver el documento desde Movimientos de stock

### Agregado
- Stock → Movimientos de stock: botón "Ver" en cada movimiento que abre
  el documento que lo generó (venta, recepción de mercadería, traslado,
  salida de mercadería o nota de crédito) con sus productos y totales.
  Venta, salida y nota de crédito se pueden imprimir en A4 desde ahí.

## [0.25.1] — Corrección al editar precios de un producto

### Corregido
- Productos: al modificar a mano un precio (cliente final, minorista o
  mayorista) la pantalla quedaba en blanco por un error en el aviso
  "Volver al automático". Ya se puede editar el precio con normalidad.

## [0.25.0] — Devoluciones y notas de crédito internas

### Agregado
- Facturación → Devoluciones: devolución total o parcial de una venta
  vigente, con nota de crédito interna (NC-000001...) en A4 para el
  legajo (sin validez fiscal).
- La devolución reingresa el stock al depósito elegido, respeta el
  descuento proporcional de la venta y se acredita primero contra el
  saldo pendiente de la venta; el resto se reintegra en efectivo o por
  transferencia desde una cuenta bancaria (movimiento "Devolución a
  cliente" en Bancos).
- Permiso nuevo `pos.devolver` (administrador y gerencia).
- Reglas de Firestore: colección `devoluciones` y nueva vía de
  actualización de `ventas` (**hay que volver a publicar firestore.rules**).

### Cambiado
- Una venta con devoluciones ya no se puede anular.

### Limitaciones conocidas
- Una devolución no se puede anular.
- Los informes de ventas y las comisiones todavía no descuentan las devoluciones.

## [0.24.1] — Corrección en Roles y permisos

### Corregido
- Roles y permisos: la descripción de cada rol se superponía con la
  columna "Usuarios activos". Ahora el texto se ajusta en varias líneas.

## [0.24.0] — Roles y permisos

### Agregado
- Seguridad → Roles y permisos (solo administrador): pantalla de consulta
  con los 7 roles, qué hace cada uno y qué usuarios activos tiene; matriz
  de acceso a módulos y matriz de acciones sensibles (anular ventas,
  cobros y pagos, conciliar, aprobar, descuentos, etc.). Marca el rol de
  quien mira y avisa si hay usuarios activos sin un rol válido.
- Exportación de la matriz a Excel y PDF.
- Lee la misma matriz que usa el menú (permissions.js), así que siempre
  refleja lo vigente. No cambia ningún permiso ni firestore.rules.

### Nota
- Los permisos siguen definidos en el código y validados por las reglas
  de Firestore; la pantalla no los edita.

## [0.23.0] — Vendedores y comisiones

### Agregado
- Facturación → Vendedores (admin y gerencia): maestro de vendedores
  (nombre, C.I., teléfono y % de comisión) y reporte "Ventas y comisiones".
- Punto de venta: selector opcional "Vendedor". La venta guarda el
  vendedor y el % de comisión que tenía en ese momento (cambiar el %
  después solo afecta a las ventas nuevas).
- Reporte por período: ventas, total con y sin IVA, ticket promedio y
  comisión de cada vendedor, con el detalle de sus ventas, exportable a
  Excel y PDF. La comisión se puede calcular sobre el total sin IVA
  (por defecto) o con IVA. Las ventas anuladas no cuentan; las ventas sin
  vendedor se agrupan aparte.
- Informe de ventas: nueva agrupación "Vendedor" (la anterior "Vendedor /
  usuario" pasa a llamarse "Usuario que registró la venta").
- firestore.rules: nueva colección `vendedores`. Hay que republicar las
  reglas.
- permissions.js: acción `facturacion.vendedores`.

### Limitaciones conocidas
- Las ventas anteriores a esta versión no tienen vendedor y figuran como
  "Sin vendedor asignado".
- Todavía no se registra el pago de las comisiones: es un reporte.

## [0.22.0] — Precios automáticos por tipo de cliente

### Agregado
- Seguridad → Política de precios: porcentaje de gastos fijos (único para
  todos los productos), margen de cada tipo de cliente y cantidad mínima
  habitual de los revendedores, con un ejemplo del cálculo en pantalla.
  Botón "Guardar y recalcular todos los precios".
- Cálculo automático: costo (sin IVA) + gastos fijos + margen del tipo de
  cliente + IVA del producto (10 % por defecto), redondeado a guaraníes.
- Clientes: nuevo campo "Tipo de cliente" (Cliente final, Revendedor
  minorista, Revendedor mayorista). Define qué precio se cobra.
- Productos: costo editable y tres precios (uno por tipo de cliente).
  Cada precio puede ajustarse a mano para evitar números "feos"; el
  sistema avisa cómo cambia el margen de ese tipo de cliente. Los gastos
  fijos nunca se alteran. "Volver al automático" restaura el cálculo.
  Los precios ajustados a mano se marcan con ✎ en el listado.
- Cada recepción de mercadería recalcula los precios con el nuevo costo
  (los ajustados a mano se conservan).
- Punto de venta: el precio sale del tipo de cliente elegido; avisa (sin
  bloquear) si la venta no llega a la cantidad mínima habitual.
- Las ventas guardan el tipo de cliente aplicado.
- Listado y exportaciones de Productos: costo y los tres precios.
- firestore.rules: nueva colección `parametros` (lectura para todos,
  escritura admin/gerencia). Hay que republicar las reglas.

### Cambió
- Se reemplaza el precio mayorista por cantidad (cantidad mayorista) por
  el precio según el tipo de cliente. Los productos conservan sus campos
  anteriores hasta que se recalculan.

## [0.21.0] — Anulación de cobros y de pagos a proveedores

### Agregado
- Finanzas → Cuentas a cobrar: botón "Anular" en cada cobro (admin y
  gerencia), con motivo obligatorio. Las ventas vuelven a tener el saldo
  pendiente, se restituye la deuda del cliente y, si el cobro entró a un
  banco, se registra el movimiento inverso en esa cuenta.
- Finanzas → Pagos a proveedores: botón "Anular" en cada pago, con la
  misma lógica: las facturas recuperan su saldo y se revierte el débito
  bancario.
- Los cobros y pagos anulados quedan en el historial con estado
  "Anulado" (motivo y usuario) y su recibo / comprobante se reimprime con
  marca "ANULADO". Nada se borra.
- Movimientos financieros: la anulación deja un asiento inverso.
- Bancos: nuevos tipos de movimiento "Anulación de cobro" y "Anulación
  de pago".
- firestore.rules: cobros y pagos admiten una única anulación; ventas y
  recepciones pueden recuperar saldo (sin superar su total) solo para
  admin y gerencia. Hay que republicar las reglas.
- permissions.js: acciones `finanzas.anular_cobro` y `finanzas.anular_pago`.

### Limitaciones conocidas
- Un cobro no se puede anular si alguna de sus ventas ya fue anulada.
- Si el movimiento bancario original ya estaba conciliado, el movimiento
  inverso queda pendiente de conciliar.

## [0.20.0] — Salidas de mercadería (obsequios y probadores)

### Agregado
- Stock → Salidas (obsequios y probadores): registro de productos que
  salen del depósito sin venta. Datos: tipo (obsequio o probador /
  muestra), depósito, a quién se entrega, C.I./RUC, motivo, quién
  autoriza, observaciones y productos con cantidad.
- Cada salida descuenta el stock del depósito en la misma operación,
  deja un movimiento de egreso en Movimientos de stock y toma el último
  costo de cada producto para valorizar la salida.
- Documento A4 para el legajo administrativo (PDF): empresa, número
  SL-000001, datos de la salida, detalle con costo, total y tres líneas
  de firma (entregado por, autorizado por, recibido por). Se puede
  reimprimir desde el listado. Las salidas anuladas salen con marca
  "ANULADO".
- Anulación (admin y gerencia): repone el stock y deja constancia del
  motivo.
- Listado con búsqueda, filtros por tipo y estado, y exportación a Excel
  (una fila por producto).
- firestore.rules: nueva colección `salidasProductos` (hay que
  republicar las reglas).
- permissions.js: acción `stock.anular_salida`.

## [0.19.0] — Bancos

### Agregado
- Finanzas → Bancos: alta y edición de cuentas bancarias (banco, alias,
  N° de cuenta, titular, tipo, saldo inicial) con saldo actualizado en
  cada movimiento; las cuentas se desactivan, no se borran.
- Movimientos bancarios: depósito, retiro / débito (comisiones, gastos) y
  transferencia entre cuentas propias (genera dos movimientos enlazados).
- Cobros a clientes y pagos a proveedores: si la forma de pago no es
  efectivo se elige la cuenta bancaria, y el movimiento se acredita o
  debita en la misma operación (guarda el vínculo para poder anular).
- Conciliación: tildar los movimientos que aparecen en el extracto
  (uno por uno o todos los visibles), saldo en libros vs. saldo
  conciliado y comparación contra el saldo del extracto bancario.
- Extracto de movimientos con saldo corrido, exportable a Excel y PDF.
- firestore.rules: nuevas colecciones `cuentasBancarias` y
  `movimientosBancarios` (solo la marca de conciliación es editable).

### Limitaciones conocidas
- Las ventas del POS pagadas por transferencia o tarjeta todavía no se
  acreditan solas en un banco: se registran con "Depósito".
- Los cobros y pagos hechos antes de esta versión no tienen cuenta.

## [0.18.1] — Buscador en Productos

### Agregado
- Productos: buscador (sin distinguir mayúsculas ni tildes; varias palabras
  a la vez) por nombre, código interno, códigos de barra, marca, línea o
  categoría; filtros por marca, categoría y estado, con contador y botón
  "Limpiar". Exportar PDF/Excel usa el resultado filtrado.

## [0.18.0] — Informes de Ventas, Stock y Compras

### Agregado
- Informes → Ventas: período a elegir (con atajos Hoy / Este mes / Mes
  anterior / Últimos 30 días) y agrupación por producto, cliente, forma
  de pago, día o usuario. Indicadores: total vendido, ticket promedio,
  descuentos, IVA incluido y ventas a crédito. Las anuladas no se cuentan.
- Informes → Stock: existencias por depósito (o todos, con una columna
  por depósito), valorizadas al último costo y al precio minorista, con
  unidades vendidas en los últimos 90 días. Filtros por depósito, marca,
  categoría, "solo con stock" y "baja rotación" (con stock y sin ventas
  en 90 días).
- Informes → Compras: recepciones del período agrupadas por proveedor,
  producto (con costo promedio), condición de pago o día; compras a
  crédito y saldo pendiente.
- Los tres informes se exportan a Excel y a PDF (con logo y nombre de la
  empresa, totales y numeración de páginas).
- Menú Informes: nueva entrada "Compras".

## [0.17.0] — Finanzas: Pagos a proveedores

### Agregado
- Recepción de mercadería: nueva "Condición de pago" (Contado o Crédito)
  y fecha de vencimiento opcional. Una recepción a crédito queda como
  factura abierta con `saldoPendiente`. La lista muestra la condición.
- Finanzas → Pagos a proveedores: deuda total y vencida, deuda por
  proveedor con su próximo vencimiento, y "Pagar": monto (total o
  parcial), forma de pago y observaciones. El pago se aplica primero a las
  facturas que vencen antes.
- Cada pago es un registro inmutable (PG-000001, contador atómico) y, en
  la misma transacción, baja el saldo de las facturas y genera un
  movimiento financiero de egreso.
- Comprobante de pago en A4 (PDF, sin validez fiscal), al pagar y desde
  "Últimos pagos". Comparte el diseño del recibo de cobro.
- Dashboard: "Cuentas a pagar" con datos reales (total, facturas y vencidas).
- Reglas: nueva colección `pagosProveedores`; `recepciones` admite una
  actualización que solo reduce `saldoPendiente` (admin/gerencia/finanzas).

### Nota
- Las recepciones cargadas antes de esta versión no tienen condición de
  pago: se consideran contado (sin deuda).

## [0.16.0] — IVA por producto y liquidación en ventas

### Agregado
- Productos: nuevo campo IVA (10 %, 5 % o Exenta). Por defecto 10 %; los
  productos existentes sin dato se tratan como 10 %. Los precios de
  venta incluyen el IVA. Columna IVA en la lista y en las exportaciones
  a Excel y PDF.
- Ventas: cada ítem guarda su tasa (`ivaTasa`) y la venta guarda la
  liquidación (`liquidacionIva`: exentas, gravadas y IVA 5 %, gravadas e
  IVA 10 %, total IVA). El descuento se reparte proporcionalmente entre
  los ítems antes de calcular el IVA (10 % = neto/11, 5 % = neto/21).
- Comprobante A4: columnas de valor de venta Exentas / 5 % / 10 %, fila
  de subtotales por tasa y liquidación del IVA con total IVA. El ticket
  de 80 mm y el detalle en Ventas también muestran el IVA.
- Las ventas anteriores a esta versión se calculan como 10 % al imprimir.

### Cambiado
- El campo reservado `iva: null` por ítem se reemplazó por `ivaTasa`.
  Los campos de facturación electrónica (SIFEN) siguen sin implementarse
  (`fiscal: null` queda reservado en la venta).

## [0.15.0] — Dashboard con datos reales

### Agregado
- Inicio: indicadores en tiempo real — ventas del día y del mes (con
  cantidad de ventas), ticket promedio del mes, productos con stock bajo
  (y agotados), cuentas a cobrar (total y clientes).
- Gráfico de ventas de los últimos 7 días, ranking de los 5 productos
  más vendidos del mes y tabla de stock bajo/agotado.
- Las ventas anuladas no se cuentan. Si el rol no puede leer ventas, los
  indicadores de ventas se muestran como "—".
- Stock bajo = hasta 5 unidades (constante `UMBRAL_STOCK_BAJO`); solo
  cuenta productos que alguna vez tuvieron stock cargado.
- "Cuentas a pagar" queda en "—" hasta que exista Pagos a proveedores.

## [0.14.0] — Finanzas: Cuentas a cobrar

### Agregado
- Finanzas → Cuentas a cobrar: lista de clientes con saldo pendiente
  (total a cobrar), y "Cobrar" por cliente: monto (por defecto todo el
  saldo, o un cobro parcial), forma de pago y observaciones. El monto se
  imputa automáticamente a las ventas a crédito más antiguas.
- Cada cobro es un registro inmutable (CB-000001, contador atómico) y, en
  la misma transacción, baja el saldo de las ventas y del cliente y
  genera un movimiento financiero de ingreso (base para Bancos/Finanzas).
- Recibo de cobro en A4 (PDF, sin validez fiscal) al cobrar y desde el
  historial "Últimos cobros".
- Al anular una venta a crédito que ya tuvo cobros, el sistema avisa que
  ese dinero hay que devolverlo al cliente aparte y lo registra en la
  venta (`cobradoAlAnular`).
- Reglas: nueva colección `cobros` (admin/gerencia/finanzas, inmutable);
  `ventas` admite una actualización que solo reduce `saldoPendiente`.

## [0.13.0] — Anulación de ventas

### Agregado
- Ventas → Ver → "Anular venta" (solo admin y gerencia), con motivo obligatorio.
  En una sola transacción: devuelve el stock al depósito de la venta
  (movimiento "ingreso" con motivo "Anulación de venta V-…"), descuenta el
  crédito pendiente del saldo del cliente y marca la venta como anulada
  (quién, cuándo y por qué). Una venta solo se puede anular una vez.
- Las ventas anuladas se ven con su estado en el historial, tienen filtro
  "Anuladas", no suman al total mostrado, y su comprobante A4 sale con la
  marca "ANULADO".
- Reglas: `ventas` permite solo esa actualización (emitida → anulada, con
  campos acotados); sigue sin permitir editar ni borrar.

## [0.12.0] — Comprobante de venta en A4

### Agregado
- Comprobante de venta en hoja A4 (PDF), con el orden de campos de una
  factura: franja "sin validez fiscal", encabezado de empresa (logo,
  dirección de la sucursal predeterminada, ciudad, teléfono, correo,
  RUC) y número de comprobante, datos del cliente, fecha, condición de
  venta y moneda, detalle (código, descripción, unidad, cantidad, precio,
  valor de venta; varias páginas si hace falta), forma de pago, saldo a
  cobrar, subtotal, descuento, total y total en letras, y pie con
  usuario y numeración de páginas.
- Se imprime desde el POS al terminar la venta y desde Ventas → Ver.
  El ticket de 80 mm sigue disponible como alternativa.
- Configuración → Empresa: nuevos datos RUC, ciudad, teléfono y correo
  (todos opcionales) para el encabezado del comprobante.

### Nota
- Todavía no hay columnas de IVA (exentas / 5% / 10%): los productos aún
  no tienen tasa de IVA. Se agregan junto con la factura electrónica.

## [0.11.0] — Facturación / POS: Punto de venta, Ventas y Clientes

### Agregado
- Facturación / POS → Clientes: maestro (nombre, RUC/C.I., teléfono,
  email, dirección) con baja lógica. Acumula `saldoPendiente` por ventas a crédito.
- Facturación / POS → Punto de venta: buscador por nombre/código y
  lector de código de barra (Enter agrega directo), carrito con cantidades,
  precio mayorista automático al llegar a la cantidad mínima, descuento
  (solo admin/gerencia/cajero), pagos divididos (efectivo, tarjeta,
  transferencia, crédito a cobrar), vuelto de efectivo y selección de
  depósito de salida.
- La venta se registra en una sola transacción: código V-000001, precios
  tomados del producto en ese momento, valida stock suficiente, descuenta
  `stockPorDeposito`/`stockTotal`, genera movimientos de stock tipo
  "egreso" y suma el crédito al saldo del cliente.
- Ticket interno de 80 mm en PDF (con logo), descargable al vender y
  desde el historial. Sin validez fiscal.
- Facturación / POS → Ventas: historial con filtro contado/crédito, detalle y reimpresión.
- Campos reservados en cada venta para después: `fiscal: null` (SIFEN),
  `cajaId: null` (cajas), `iva: null` por ítem.
- Finanzas → "Clientes" pasó a llamarse "Cuentas a cobrar" (pronto).

### Reglas de seguridad
- Cajero y vendedor pueden actualizar en productos solo `stockPorDeposito`,
  `stockTotal` y `actualizadoEn`, y crear movimientos de stock solo de
  tipo egreso. Vendedor puede crear ventas.

## [0.10.1] — Migración a nuevo proyecto Firebase

### Cambiado
- `firebase-config.js` apunta al proyecto `erp-carlosg-2` (nueva cuenta
  de Google). Sitio: https://gvivetelecom-lang.github.io/erp-carlosg-2/
- Se agregaron scripts de respaldo/migración en `migracion/`
  (exportar e importar toda la base, conservando IDs y contadores).

## [0.10.0] — Compras: Órdenes de compra

### Agregado
- Compras → Órdenes de compra: pedido al proveedor (proveedor, depósito
  de destino, fecha estimada, ítems con cantidad y costo; sugiere el
  último costo del producto). Código OC-000001 con contador atómico.
  No mueve stock.
- Estados: Pendiente → Recibida parcial → Recibida, o Anulada (solo si
  aún no recibió mercadería). Filtro por estado y detalle con cantidad
  pedida vs. recibida.
- Recepción de mercadería ahora puede vincularse a una orden abierta:
  precarga proveedor, depósito y lo pendiente; valida que no se reciba
  más de lo pedido; actualiza la orden (parcial/recibida) en la misma
  transacción que suma el stock.
- Reglas: nueva colección `ordenesCompra` (sin borrado físico).

## [0.9.0] — Compras: Proveedores y Recepción de mercadería

### Agregado
- Compras → Proveedores: maestro (razón social, RUC, teléfono, email,
  dirección, condiciones de pago) con baja lógica.
- Compras → Recepción de mercadería: ingreso de stock contra la factura
  del proveedor (proveedor, depósito destino, N° de factura, ítems con
  cantidad y costo unitario, total). Código RC-000001 con contador
  atómico; suma stock por depósito, guarda `costoUltimo` en el producto
  y genera un movimiento de tipo "ingreso" visible en Movimientos de stock.
- El documento `recepciones` incluye `ordenCompraId: null`, reservado
  para vincular la futura Orden de compra sin migrar datos.
- Reglas: nueva colección `recepciones` (inmutable); `compras` puede
  crear movimientos de stock; `deposito` puede leer proveedores y ve el
  módulo Compras.

### Corregido
- Traslado y Recepción rechazan el mismo producto repetido en una sola
  operación (antes el segundo renglón pisaba el stock calculado del primero).
- Texto de ayuda de Productos actualizado (ya no dice "no disponible").

## [0.8.0] — Exportar Productos a PDF y Excel

### Agregado
- En Stock → Productos: botones "Exportar PDF" y "Exportar Excel" junto
  al título. Ambos exportan exactamente lo que está cargado en pantalla
  (código interno, nombre, código de barra, marca, línea, categoría,
  precios mayorista/minorista, stock y estado).
- El PDF incluye el logo de la empresa (el mismo que se subió en
  Configuración) arriba de la tabla, junto con el nombre de la empresa
  y la fecha de generación.
- Todo corre en el navegador, sin backend: se agregaron las librerías
  SheetJS (Excel) y jsPDF + autoTable (PDF) vía CDN en `index.html`.

## [0.7.0] — Traslado de mercadería + auditoría de stock

*(Reemplaza por completo el enfoque de la versión 0.7.0 anterior — esa
no llegó a subirse al repositorio.)*

### Agregado
- **Stock → Traslado de mercadería**: mueve stock entre depósitos con
  una nota de remisión (código autogenerado `R-000001`, depósito de
  origen y destino, observaciones, y una lista de productos con
  cantidad). Se puede agregar más de un producto por remisión. Valida
  que haya stock suficiente en el origen para cada producto antes de
  confirmar.
- **Stock → Movimientos de stock** pasó a ser una pantalla de solo
  lectura: un historial de auditoría de todo lo que se movió, con
  filtros por tipo y por producto. Ya no tiene botón para crear
  movimientos sueltos a mano — los movimientos se generan
  automáticamente desde Traslado de mercadería (y, más adelante, desde
  Compras y Facturación cuando se construyan esos módulos).
- Colección `remisiones` (inmutable, mismo patrón que
  `movimientosStock`): cada traslado confirmado genera un movimiento de
  tipo "Transferencia" por cada producto, todo en una sola transacción
  junto con la actualización de `producto.stockPorDeposito`.

### Quitado
- Se sacó el formulario genérico de "Nuevo movimiento" (que permitía
  crear Ingreso/Egreso/Transferencia/Ajuste sueltos a mano) — no
  encajaba con la idea de que Movimientos de stock sea un registro de
  auditoría, no un lugar para cargar movimientos manualmente.

## [0.6.1] — Corrección de bug

### Corregido
- En páginas con tablas anchas (como Productos), toda la pantalla se
  corría hacia la derecha en vez de que solo la tabla scrolleara —
  bug clásico de CSS Grid: la columna de contenido no tenía
  `min-width: 0`, así que crecía para acomodar la tabla y empujaba todo
  lo demás (barra superior incluida) fuera de la pantalla. Se agregó
  la clase `.main-panel` con `min-width: 0` para que ahora sea
  `.table-scroll` la única parte que scrollea horizontalmente.

## [0.6.0] — Responsive + imagen de producto

### Agregado
- **Imagen de producto**: se puede subir una foto (PNG/JPG) por producto,
  con el mismo mecanismo que el logo de la empresa — se redimensiona y
  comprime en el navegador (JPEG, hasta 480px de lado mayor) y se guarda
  como imagen chica en el propio documento de Firestore, sin necesitar
  Firebase Storage. Se ve como miniatura en la tabla y en grande dentro
  del formulario.
- **Layout responsive**: por debajo de 860px de ancho, el menú lateral
  pasa a ser un panel deslizable que se abre con el botón ☰ en la barra
  superior (antes directamente desaparecía y no había forma de navegar
  desde el celular). Se ajustaron además el padding del contenido, las
  tarjetas de KPIs/módulos, el tamaño de las tablas y la barra superior
  para pantallas angostas.

### Notas técnicas
- El helper `redimensionarImagenADataUrl` ahora acepta formato y calidad
  de salida (antes siempre PNG) para poder comprimir mejor las fotos de
  producto sin tocar el comportamiento del logo.

## [0.5.0] — Ficha de Productos ampliada

### Agregado
- Código interno autogenerado (formato `P-000001`), usando un contador
  atómico en `contadores/productos` (sección 15.5 de la especificación)
  para que nunca se repita o se pierda un código aunque dos personas
  creen productos al mismo tiempo. No es editable una vez creado.
- Código de barra principal + botón para agregar códigos de barra
  adicionales (variantes, presentaciones, códigos viejos, etc.).
- Precio de venta mayorista y minorista por separado, más "Cantidad
  mayorista": a partir de cuántas unidades se aplica el precio
  mayorista (ese cálculo se usará más adelante en el POS, todavía no
  construido).

### Cambiado
- Se sacaron los campos viejos "Código / SKU" y "Precio de venta"
  únicos — quedan reemplazados por los de arriba. Si ya habías cargado
  productos con el formulario anterior, esos registros no van a tener
  código interno (se asigna solo al crear, no al editar) — avisame si
  los querés migrar y armamos un script para asignárselo.

## [0.4.3] — Corrección de bug

### Corregido
- El logo en el sidebar se desbordaba del encabezado (rompía el layout,
  tapando "Buscar página" e "Inicio"). Se le dio un alto fijo de 36px a
  la imagen y `overflow: hidden` al contenedor, en vez de depender solo
  de `max-height`, que no lo estaba conteniendo de forma confiable.

## [0.4.2] — Corrección de bug

### Corregido
- Alta de registros nuevos en Marcas, Líneas, Categorías y Depósitos
  fallaba con el error "Unsupported field value: undefined" porque el
  formulario mandaba un campo `id: undefined` dentro del documento
  nuevo. El mensaje en pantalla decía "revisá los permisos", pero el
  problema no era de permisos — era este bug. Corregido en
  `MaestroCRUD` (app.js).

## [0.4.1] — Ajuste visual

### Corregido
- Logo en la pantalla de login: se agrandó (de 56px a 96px de alto) y
  se centró horizontalmente arriba del formulario.

## [0.4.0] — Fase 2 · Maestros de Stock completos

### Agregado
- Stock → Categorías (maestro CRUD, mismo patrón que Marcas/Líneas).
- Stock → Depósitos (maestro CRUD, con campo de dirección opcional).
- Stock → Productos: ficha propia (no usa el patrón genérico) con
  selects a Marca, Línea y Categoría, código/SKU opcional y precio de
  venta. El stock por depósito queda para el módulo de Movimientos de
  stock, todavía pendiente.

### Notas de versionado
- El número de versión vive en `firebase-config.js` (`APP_VERSION`) y
  se refleja en el pie del menú lateral de la app. Cada entrega que
  agrega o cambia funcionalidad suma una versión "minor" (0.X.0) acá en
  el changelog; los ajustes menores sin funcionalidad nueva sumarían un
  "patch" (0.X.Y).

## [0.3.0] — Fase 1 · Base (continuación)

### Agregado
- Logo de la empresa: se puede subir un PNG o JPG desde Seguridad →
  Empresa y sucursales. Se redimensiona en el navegador (sin subirlo a
  ningún servidor) y se guarda como imagen chica dentro del mismo
  documento de configuración en Firestore. Se muestra en la barra
  lateral y en la pantalla de login.
- `configuracion/general` ahora se puede leer sin haber iniciado sesión
  (nombre de la empresa + logo no son datos sensibles y hacen falta en
  la pantalla de login).

## [0.2.0] — Fase 1 · Base (continuación)

### Agregado
- Alta de usuarios nuevos desde la app (Seguridad → Usuarios → "+ Nuevo"):
  crea la cuenta en Firebase Authentication y su perfil en Firestore en
  un solo paso, sin cerrar la sesión del admin que lo está creando.
- Módulo Seguridad → Empresa y sucursales: nombre de la empresa y CRUD
  de sucursales (con una marcada como predeterminada). La barra superior
  ahora lee estos valores de Firestore en vez de mostrarlos fijos.
- Módulo Stock → Líneas (mismo patrón de maestro que Marcas).
- Reglas de Firestore para `configuracion` y `sucursales`.

## [0.1.0] — Fase 1 · Base

### Agregado
- Login con Firebase Authentication (email/contraseña).
- Layout general: sidebar colapsable con el menú completo del sistema,
  barra superior con contexto de empresa/sucursal y usuario.
- Módulo Seguridad → Usuarios (listado y edición de perfil).
- Módulo Stock → Marcas (maestro CRUD completo, patrón replicable).
- `firestore.rules` con matriz de permisos por rol y colecciones
  transaccionales inmutables.
- Pantallas de "módulo no activado" para Tienda Online, Contabilidad y
  Facturación electrónica.
- Pantallas de "en construcción" para el resto de las páginas del menú.
