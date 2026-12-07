# Sucursales

Cómo funciona cadencia cuando un negocio tiene más de un local.

Todo lo de aquí está comprobado contra el código, no contra la memoria. Si algo
cambia, este archivo se cambia con ello.

---

## El nudo del asunto

Antes de las opciones conviene entender la decisión de fondo, porque de ahí sale
todo lo demás:

- **La visita es de una sucursal.** Pasó en un lugar y la sellaron unas manos.
  No hay duda posible.
- **El cliente es del negocio, no de una sucursal.** Su tarjeta junta en Centro
  y canjea en Norte, y eso es justamente lo que la hace valiosa.

Por eso *«los clientes de mi sucursal»* no existe solo: hay que definirlo. Y
como una cadena propia y una franquicia con dueños distintos quieren lo
contrario —y las dos tienen razón—, **lo elige el dueño**. No lo decidimos
nosotros.

---

## Las piezas

| Pieza | Qué es | Dónde se configura |
|---|---|---|
| **Sucursal** | Nombre, dirección, coordenadas, activa o no | Ajustes → Sucursales |
| **Personal** | Quien sella, con su PIN. Pertenece a una sucursal o «en todas» | Ajustes → Sucursales → Quién trabaja dónde |
| **Cuenta** | Quien entra al panel con correo y contraseña. Dueño o gerente | Ajustes → Accesos |
| **Stand** | Un QR por sucursal, para que se sepa cuál trae gente | Ajustes → Tu stand |

**Personal y cuenta no son lo mismo**, y conviene no confundirlos. El PIN del
personal no es una cuenta: solo firma quién selló. Un encargado que necesita el
panel necesita su propia cuenta, con su propia contraseña.

---

## Las dos opciones que elige el dueño

Están en **Ajustes → Sucursales → Cómo trabajan entre ellas**.

### 1. ¿Quién puede sellar?

| Opción | Qué significa | Para quién |
|---|---|---|
| **Cualquier sucursal, a cualquier cliente** *(por omisión)* | Como una sola tienda con varias puertas | Cadena propia |
| **Cada sucursal, solo a los suyos** | Solo se le sella a quien atendieron ahí primero | Locales con dueños distintos |

Con la segunda, si alguien intenta sellarle a un cliente de otro local, la caja
le contesta: *«Esa tarjeta es de Centro. Aquí no se le puede sellar.»*

### 2. Un cliente que va a las dos, ¿de quién es?

| Opción | Qué significa |
|---|---|
| **De las dos** *(por omisión)* | Sale en las listas de ambas sucursales |
| **De donde lo atendieron primero** | Una sola sucursal lo ve en su lista |

Esta opción **no cambia quién puede sellar**: cambia **quién lo ve** en su panel.

> Si las dos sucursales le mandan un aviso personal el mismo día, solo le llega
> uno: el freno de avisos es por persona, no por sucursal.

---

## Quién ve qué

| | Dueño | Gerente **sin** sucursal | Gerente **de** una sucursal |
|---|---|---|---|
| Clientes | Todos | Todos | Los suyos (según la opción 2) |
| Visitas | Todas | Todas | Solo las de su sucursal |
| Canjes | Todos | Todos | Solo los de su sucursal |
| Personal | Todo | Todo | El suyo y el que está «en todas» |
| Ajustes del negocio | Sí | **No** | **No** |
| Crear sucursales / dar accesos | Sí | **No** | **No** |

Esto **no es maquillaje de pantallas**: lo impone la base de datos. Un gerente
no puede subirse el premio ni bajarse la meta aunque intente entrar por otro
lado, porque cambiar el negocio pide ser dueño.

---

## Cómo se decide la sucursal de cada cosa

**De una visita o un canje:** sale de **quien atiende** —del PIN que se usó—, no
de un selector en la pantalla. Así no se puede equivocar ni cambiar desde el
mostrador. Si quien atiende está «en todas», la visita queda sin sucursal.

**De un cliente:** se escribe **una sola vez** y después ya no cambia. Se toma,
en este orden:

1. **El stand por el que se inscribió**, si escaneó el QR de una sucursal.
2. **La primera vez que le sellan**, si se inscribió por otro camino.

El paso 1 importa más de lo que parece: sin él, quien se inscribe y no vuelve
—justo el que querrías recuperar— se quedaría sin sucursal para siempre.

---

## El stand de cada sucursal

Cada sucursal tiene su **clave corta** (por ejemplo `centro`), que viaja en el
enlace del QR. La clave **se hace del nombre una sola vez y no cambia al
renombrar la sucursal**: los carteles ya impresos siguen sirviendo.

Si alguien llega con una clave que no existe, se inscribe igual, nada más sin
sucursal. Nunca se inventa una.

---

## En la cartera del cliente

La tarjeta guardada aparece en la pantalla del celular **al pasar cerca de
cualquiera de los locales**, no solo de uno. Apple acepta hasta **diez
ubicaciones** por pase y el radio es de **150 metros**.

Para que funcione, cada sucursal necesita sus coordenadas puestas en Ajustes.
Sin coordenadas la tarjeta funciona igual, simplemente no aparece sola.

---

## Los reportes

En **Análisis**, el dueño tiene un filtro de sucursal: «Todas» o cada una. Un
gerente con sucursal no ve el filtro, porque solo tiene una.

La exportación de visitas incluye una columna con la sucursal de cada una.

---

## Qué es del negocio entero y no de cada sucursal

Esto suele ser la primera pregunta que llega, así que conviene tenerlo claro:

- **La tarjeta** — meta, premio, colores, sello, vigencia. Una sola para todo el
  negocio. No hay premios distintos por sucursal.
- **El cobro** — el plan es del negocio, no de cada local.
- **El aviso general de la cartera** — le llega a todos los clientes del
  negocio. Para algo de una sola sucursal, se usan avisos personales sobre la
  lista de esa sucursal.
- **Sellar en grupo** — el permiso se enciende por negocio. Un gerente puede
  usarlo, y la regla de «quién puede sellar» se aplica cliente por cliente.
- **El código de alta** — es para dar de alta un negocio, no una sucursal.

---

## Lo que hoy NO hace

Dicho de frente, para que nadie lo descubra tarde:

**Canjear no respeta «cada sucursal, solo a los suyos».** Sellar sí se bloquea;
entregar el premio no. Queda anotado qué sucursal lo entregó, pero no se impide.
Es defendible —el cliente debería poder recoger su premio donde sea— pero si lo
que quieres es separación total entre locales, hoy no la hay en el canje.

**No hay metas ni premios distintos por sucursal.** La tarjeta es una.

**Un gerente no puede crear sucursales ni dar accesos.** Eso es del dueño.

**No hay forma de mover un cliente de una sucursal a otra** desde el panel. Se
escribe una vez y se queda. Si hiciera falta, se cambia en la base.

---

## Cómo se configura, paso a paso

1. **Ajustes → Sucursales → «Agregar una sucursal».** Nombre, dirección y ubicación en
   el mapa. La ubicación es la que hace que la tarjeta aparezca al pasar cerca.
2. **Elige las dos reglas** de «Cómo trabajan entre ellas». Se pueden cambiar
   después; afectan de ahí en adelante.
3. **Asigna el personal.** Cada quien a su sucursal, o «en todas» para quien
   rota. De aquí sale en qué local pasó cada visita.
4. **Imprime el QR de cada sucursal** en Ajustes → «Tu stand» (en la barra
   lateral aparece como «Mi QR y mi stand»). Son distintos a propósito.
5. **Si el encargado necesita el panel**, dale acceso en Ajustes → Accesos. Se
   crea un código de 6 letras que dura **48 horas** y sirve una vez; él lo
   escribe en `/invitacion` después de crear su cuenta. Elige su sucursal al
   invitarlo.

---

## Dónde vive esto en el código

Por si hay que tocarlo:

| Qué | Dónde |
|---|---|
| Tabla y reglas | `supabase/migrations/20261124000031_sucursales.sql` |
| La sucursal en cada visita y canje | `…32_sellar_por_sucursal.sql` |
| Cuentas de encargado y quién ve qué | `…33_encargados.sql` |
| Un QR por sucursal | `…37_stand_por_sucursal.sql` |
| Las dos opciones | `negocios.config.sucursal.sellar` y `.cliente` |
| Pantalla | `src/components/business/SucursalesEditor.tsx` |
| Pruebas | `supabase/tests/prueba_sucursales.sql`, `prueba_encargados.sql` |
