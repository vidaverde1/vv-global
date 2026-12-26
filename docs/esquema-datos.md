# Esquema de datos para agentes de IA

Base: Firebase Realtime Database. Todo acceso requiere `auth != null`. No crear nodos nuevos en la raíz (`$other` los bloquea).

## `config/proveedores/{pushId}`

| Ruta | Tipo | Valores / notas |
| --- | --- | --- |
| `nombre` | string | Nombre canónico del proveedor |
| `variantes` | array<string> | Nombres tal como aparecen en `facturas.proveedor` |
| `etiquetas` | array<string> | Etiquetas libres |
| `ficha/mediosPago` | map<boolean> | Claves cerradas: `efectivo`, `transferencia`, `cheque`. **Nunca array** |
| `ficha/diasCheque` | integer | Días desde la fecha de la factura hasta el vencimiento del cheque. Solo si `ficha/mediosPago/cheque === true`; si se desmarca, guardar `null` (borra el campo) |
| `ficha/cuit` | string | Normalizado `XX-XXXXXXXX-X` cuando tiene 11 dígitos |
| `ficha/telefono` | string | E.164 cuando es normalizable (`+54...`) |
| `ficha/canalPedido` | string | Enum cerrado: `whatsapp` \| `excel` \| `ecommerce` \| `otro` |
| `ficha/pedidoWhatsapp` | string | Solo dígitos, sin `+`. Destino para `whatsapp` |
| `ficha/pedidoLink` | string | URL. Destino para `excel` / `ecommerce` |
| `ficha/pedidoNota` | string | Texto libre. Destino para `otro` |
| `ficha/activo` | boolean | `true` por defecto; `false` = baja lógica (nunca borrar variantes ni historial) |
| `ficha/notas` | string | Texto libre |
| `ficha/actualizadoEn` | number | `Date.now()` al guardar la ficha |

Proveedores antiguos sin `ficha`: tratar los campos como vacíos (`—`), sin asumir que existen.

## `facturas/{pushId}`

Campos obligatorios (validados por rules): `sucursal`, `proveedor`, `fecha` (`YYYY-MM-DD`), `monto`, `timestamp`.

Campos aditivos opcionales (solo facturas nuevas):
- `proveedorId` (string): `_id` del nodo en `config/proveedores`, resuelto por `buildProvLookup()`.
- `medioPago` (string): `efectivo` \| `transferencia` \| `cheque`.
- `diasCheque` (integer): días hasta el vencimiento cuando `medioPago === "cheque"`.

## Vinculación factura ↔ proveedor

- Histórico: `facturas.proveedor` (texto libre) se compara en minúsculas contra `config/proveedores/{id}.nombre` y cada elemento de `variantes`.
- Facturas nuevas: si el texto coincide con ese lookup, se guarda además `proveedorId`.
- Usar `proveedorId` cuando esté presente (enlace exacto e inmune a renombrados); usar `proveedor` + `variantes` para facturas antiguas o sin `proveedorId`.
- Semántica de `diasCheque`: `vencimiento = fecha_factura + diasCheque` días corridos.

## Ejemplos de pregunta → consulta

1. *"¿Qué proveedores aceptan cheque?"*
   `firebase.database().ref("config/proveedores").orderByChild("ficha/mediosPago/cheque").equalTo(true)`
   (índice `ficha/mediosPago/cheque`).
2. *"¿Qué pedidos debo hacer por WhatsApp y a qué número?"*
   `.orderByChild("ficha/canalPedido").equalTo("whatsapp")`, filtrar `ficha/activo !== false` y leer `ficha/pedidoWhatsapp` → `https://wa.me/<pedidoWhatsapp>` (índice `ficha/canalPedido`).
3. *"¿Qué facturas con cheque vencen o vencen en los próximos 30 días?"*
   `.orderByChild("medioPago").equalTo("cheque")` (o `.orderByChild("proveedorId").equalTo(id)`), calcular `fecha + diasCheque` y comparar con la fecha actual + 30 días.
