// Modelo de datos de Cadencia (prototipo v1).
// Está pensado para mapear 1:1 a tablas de Supabase más adelante.

export type Giro =
  | "cafeteria"
  | "restaurante"
  | "panaderia"
  | "barberia"
  | "estetica"
  | "spa"
  | "clinica"
  | "gimnasio"
  | "floreria"
  | "autolavado"
  | "detailing"
  | "veterinaria"
  | "tienda";

// sellos: 1 por visita · puntos: según lo gastado · cashback: % del gasto en pesos
// paquetes: sesiones prepagadas (además de sellos por visita)
export type Mecanica = "sellos" | "puntos" | "cashback" | "paquetes";

export interface LoyaltyConfig {
  mecanica: Mecanica;
  // Sellos (y paquetes)
  goal: number; // sellos para el premio · en puntos con canje "premio": puntos para el premio
  reward: string;
  unidad: string; // "sello", "corte", "lavado"...
  // Puntos: cada $pesosPorBloque gastados dan puntosPorBloque puntos
  puntosPorBloque: number;
  pesosPorBloque: number;
  canje: "premio" | "descuento"; // premio fijo al llegar a la meta, o descuento en pesos
  valorPuntoCentavos: number; // descuento: cuánto vale 1 punto, en centavos
  minPuntosCanje: number; // descuento: mínimo de puntos para usar
  // Cashback: porcentaje del gasto que se guarda como saldo
  cashbackPct: number;
  minSaldoUsoCentavos: number;
  // Premios en el camino: "a la 3, un descuento; a la 5, un pan". No gastan
  // sellos; el de la meta (goal/reward) sigue siendo el que cierra la tarjeta.
  premios?: { en: number; que: string }[];
  // Sellos de regalo al inscribirse: la tarjeta nace con unos cuantos puestos.
  // Es un empujón de arranque —cuesta más empezar de cero que seguir—, y solo
  // alcanza a quien se inscribe después de prenderlo. 0 o sin poner = ninguno.
  sellosBienvenida?: number;
  stampForPrivateReview: boolean;
  vence: ExpiryConfig;
}

/** Una fecha que le importa al cliente: el cumpleaños de alguien, un
 *  aniversario. De la otra persona solo se guarda cómo le dice el cliente
 *  («Mamá») y el día; nunca su teléfono ni su nombre completo. */
export interface FechaEspecial {
  id: string;
  etiqueta: string;
  mes: number;
  dia: number;
  /** Opcional. En un cumpleaños sobra; en un aniversario deja decir los años. */
  anio?: number | null;
  notas?: string | null;
  /** Cuántos días faltan para la próxima vez que cae. */
  enDias: number;
}

/** Una fecha próxima, vista desde el mostrador: de quién es y de qué cliente. */
export interface FechaProxima extends FechaEspecial {
  clienteId: string;
  cliente: string;
  codigo: string;
  telefonoFinal: string;
  /** Cuántos años cumple, si se guardó el año. */
  cumpleAnios?: number | null;
}

// Vencimiento del saldo (sellos, puntos o cashback). Los paquetes tienen su propia vigencia.
export interface ExpiryConfig {
  activo: boolean;
  // inactividad: todo el saldo vence si no viene en `dias`
  // por-ganancia: cada sello/punto/peso vence `dias` después de ganarlo
  modo: "inactividad" | "por-ganancia";
  dias: number;
  avisoDias: number; // con cuántos días de anticipación se avisa
}

// Reglas contra trampas, todas configurables por el negocio.
export interface AntiFraudRules {
  maxVisitasDia: number; // visitas que suman por cliente por día
  montoMinimo: number; // pesos; 0 = sin mínimo. Abajo de esto no suma.
  montoMaximo: number; // pesos; 0 = sin tope. Arriba de esto se bloquea.
  topeGananciaVisita: number; // puntos o centavos máximos por visita; 0 = sin tope
  ticket: "no" | "opcional" | "obligatorio";
  ticketUnico: boolean; // no se puede usar el mismo número de ticket dos veces
  deshacerMinutos: number; // ventana para deshacer un movimiento
  alertaFactor: number; // alerta si un empleado registra X veces su promedio diario
  // Pedir el PIN del empleado en cada movimiento. Prendido por omisión.
  // Apagado, basta con decir quién atiende: el candado pasa a ser la sesión
  // del panel. El reporte por empleado sigue igual en los dos casos.
  pinObligatorio: boolean;
}

export type MenuSource =
  | { kind: "link"; url: string }
  // El archivo vive en el almacenamiento y aquí solo queda su dirección.
  // `dataUrl` es de los que se subieron antes, cuando viajaban dentro del
  // negocio; se siguen mostrando, pero ya no se crean así.
  | { kind: "archivo"; url?: string; dataUrl?: string; mime: string; name: string }
  | { kind: "ninguno" };

export interface ServiceItem {
  id: string;
  name: string;
  price?: number;
  note?: string; // "45 min", "Lun y mié 7:00"
}

export interface PackageDef {
  id: string;
  name: string; // "Paquete 5 masajes"
  sessions: number;
  price: number;
  validDays: number;
}

export interface MessageTemplates {
  // Variables: {nombre} {negocio} {premio} {faltan} {saldo} {dias}
  teExtranamos: string;
  cercaPremio: string;
  cumpleanos: string;
  bienvenida: string;
  paqueteBajo: string;
  paqueteVence: string;
  saldoVence: string;
}

export type Tono = "cercano" | "formal" | "divertido";

/**
 * La imagen que va detrás de los sellos.
 *
 * Se guardan dos versiones y no es un descuido:
 *
 *   · `fuente` es lo que subió el dueño, reducido. Solo lo usa el editor, para
 *     poder volver a encuadrar o a desenfocar sin partir de una imagen ya
 *     tratada (desenfocar lo desenfocado no tiene vuelta atrás).
 *   · `render` es la franja ya resuelta —encuadre, zoom y desenfoque cocidos
 *     en los pixeles—, del tamaño de la tira del pase. La pintan los tres
 *     lugares donde se ve la tarjeta, para que las tres se vean igual.
 *
 * El desenfoque va cocido porque las carteras no dibujan: reciben una imagen
 * hecha, y quien la arma (satori) no sabe desenfocar. Haciéndolo aquí, el
 * iPhone enseña exactamente lo que el dueño vio al configurarla.
 *
 * La opacidad no va cocida: se aplica al pintar, encima del color de la marca.
 * Así, si mañana cambia el color, la franja sigue encima del color nuevo.
 */
export interface FranjaFondo {
  fuente: string; // la imagen del dueño (data URL), para volver a ajustarla
  render: string; // la franja ya resuelta (data URL), la que se ve
  opacidad: number; // 0 a 1
  desenfoque: number; // px, 0 = nítida
  zoom: number; // 1 = cabe justo
  x: number; // encuadre, -1 a 1 (0 = centrada)
  y: number;
}

export interface Business {
  id: string;
  slug: string;
  name: string;
  giro: Giro;
  tagline: string;
  city: string;
  address: string;
  hours: string;
  phoneWhatsApp: string; // número local del negocio, sin lada
  lada?: string; // lada del país del negocio (52 si no se dice)
  instagram?: string;
  mapsUrl?: string;
  googleReviewUrl: string;
  // La hora del local. Decide cuándo empieza "hoy" para la regla de una visita
  // por día y para los números del tablero. Columna propia, no va en config.
  zona?: string;
  // El punto del local. Con él, la tarjeta guardada aparece cuando el cliente
  // pasa cerca; sin él, esa parte simplemente no se activa.
  coords?: { lat: number; lng: number };
  // El aviso que hoy viaja en la tarjeta de todos sus clientes (una promo).
  // Se apaga solo al llegar su fecha.
  aviso?: { texto: string; hasta: string; enviado: string };
  // Lo que se lee en la pantalla de bloqueo cuando el cliente pasa cerca del
  // local. Vacío: "Tu tarjeta de <negocio>", o la promo si hay una puesta.
  textoCerca?: string;
  // Un recado que siempre vive en la tarjeta (horario, la promo de siempre).
  // No suena en el celular y no gasta avisos del mes: solo se lee.
  avisoFijo?: string;
  wifi?: { ssid: string; password: string };
  menu: MenuSource;
  services: ServiceItem[];
  brand: {
    primary: string;
    onPrimary: string;
    accent: string;
    logoText: string; // iniciales si no hay logo subido
    logoDataUrl?: string;
    sello?: string; // dibujo de cada sello de la tarjeta (ver lib/sellos.ts)
    selloDataUrl?: string; // o una imagen propia, que gana sobre el dibujo
    // Color del sello ya puesto. Sin esto se calcula solo, y a veces se
    // calcula mal: un negocio de fondo claro acaba con monedas azul noche
    // —el azul de cadencia, no el suyo— y un logo oscuro encima se pierde.
    selloFondo?: string;
    // El dibujo de la última casilla, la del premio (ver lib/premios-figuras.ts).
    iconoPremio?: string; // "regalo" | "estrella" | "trofeo"
    // Una imagen detrás de los sellos. Opcional: sin ella, el fondo es el
    // color de la marca, como siempre.
    franja?: FranjaFondo;
  };
  // Qué pasa en la pantalla del cliente cuando completa su tarjeta.
  //
  // Vive aquí y no en `brand` por una razón concreta: en la base, cualquier
  // cambio dentro de `brand` despierta las carteras de todos sus clientes
  // (es lo que vigila el disparador `cadencia_negocio_tocado`). La celebración
  // no se ve en el pase, así que no tiene por qué sonarle a nadie.
  celebracion?: "confeti" | "destello" | "ninguna";
  loyalty: LoyaltyConfig;
  rules: AntiFraudRules;
  staff: string[];
  staffMembers?: { id: string; name: string; sucursalId?: string }[]; // en modo real: personal con PIN
  // Los locales de este negocio. Vacío o uno solo = un negocio de un local,
  // que es como nacen todos.
  sucursales?: Sucursal[];
  // Quién está mirando: el dueño ve todo; un encargado, lo de su sucursal.
  rol?: "dueno" | "gerente";
  miSucursal?: string;
  // Cómo trabajan entre ellas. Lo elige el dueño, porque no hay una respuesta
  // buena para todos: una cadena propia y una franquicia quieren lo contrario.
  sucursal?: {
    // Quién puede sellar: cualquiera a cualquier cliente, o cada quien a los
    // que atendió primero.
    sellar: "todas" | "propias";
    // Un cliente que va a las dos, ¿sale en las listas de ambas o solo en la
    // de donde lo atendieron la primera vez?
    cliente: "ambas" | "primera";
  };
  packages: PackageDef[];
  reviews: {
    threshold: number;
    askEveryoneForGoogle: boolean;
  };
  missDays: number;
  tono: Tono;
  // Qué abre el stand: la página del local (menú, Wi-Fi, servicios) o directo
  // la tarjeta (registro si es nuevo, su tarjeta si ya la tiene).
  standAbre?: "pagina" | "tarjeta";
  messages: MessageTemplates;
  /** Falso cuando la plataforma puso la cuenta en pausa. Solo se lee: lo
   *  cambia /plataforma, nunca el dueño desde su panel. */
  activo?: boolean;
  blocks: {
    menu: boolean;
    servicios: boolean;
    agendar: boolean;
    wifi: boolean;
    ubicacion: boolean;
    redes: boolean;
    // El calendario de fechas especiales del cliente: el cumpleaños de su mamá,
    // su aniversario. Apagado por omisión; lo prende quien lo necesita.
    fechas: boolean;
  };
  createdAt: string;
}

/** Un negocio visto desde la plataforma (el tablero del dueño de cadencia). */
export interface NegocioEnPlataforma {
  id: string;
  slug: string;
  nombre: string;
  giro: Giro;
  activo: boolean;
  plan_centavos: number;
  cobro_dia: number;
  arranque: string;
  creado_en: string;
  notas?: string | null;
  dueno?: string | null;
  /** El correo con el que entra el dueño. Es con el que hay que hablarle. */
  correo?: string | null;
  clientes: number;
  visitas30: number;
  /** Las de 400 días: es lo que el panel del dueño se trae al abrir, y de
   *  ahí sale el aviso de cuándo un negocio empieza a pesar. */
  visitas400: number;
  ultima_visita?: string | null;
  pagado_este_mes: boolean;
  // Lo que debe hoy: la suma de sus meses sin saldar, cuántos son y desde
  // cuándo. Sale de los cobros, no de restar meses a ojo.
  debe_centavos: number;
  meses_debiendo: number;
  debe_desde?: string | null;
  vencido: boolean;
  /** El mes que toca saldar: el más viejo sin pagar. Nulo si está al día. */
  mes_por_cobrar?: string | null;
  /** La fecha del próximo pago: la del mes que debe, o la del mes que sigue. */
  proximo_cobro?: string | null;
  ultimo_pago?: { periodo: string; monto_centavos: number; pagado_en: string } | null;
  meses_pagados: number;
}

/** Un mes de un negocio: lo que se le cobra y cómo quedó. */
export interface CobroEnPlataforma {
  periodo: string;
  monto_centavos: number;
  vence_en: string;
  estado: "por_cobrar" | "pagado" | "perdonado";
  pagado_en?: string | null;
  metodo?: string | null;
  referencia?: string | null;
  nota?: string | null;
}

export interface PagoEnPlataforma {
  periodo: string;
  monto_centavos: number;
  pagado_en: string;
  metodo?: string | null;
  nota?: string | null;
}

export interface CodigoDeAlta {
  codigo: string;
  creado_en: string;
  vence_en: string;
  nota?: string | null;
  usado_en?: string | null;
  vigente: boolean;
  negocio?: string | null;
}

/** Un aviso ya mandado por la cartera. */
export interface Aviso {
  id: string;
  texto: string;
  hasta: string;
  enviadoEn: string;
  enviadoPor?: string;
  google?: string;
  apple?: number;
}

export interface Sucursal {
  id: string;
  // La que va en el enlace de su stand. Se hace del nombre una vez y no
  // cambia al renombrar: los carteles impresos la llevan.
  clave?: string;
  name: string;
  address?: string;
  coords?: { lat: number; lng: number };
  activa: boolean;
}

export interface Visit {
  id: string;
  customerId: string;
  at: string;
  sucursalId?: string;
  spent?: number;
  stamps: number; // lo ganado: sellos, puntos o centavos de cashback
  staff: string;
  packageId?: string; // si se descontó una sesión de paquete
  ticket?: string;
  undoneAt?: string; // movimiento deshecho (queda para auditoría)
  undoneBy?: string;
}

export interface Redemption {
  id: string;
  customerId: string;
  at: string;
  reward: string;
  puntos?: number; // puntos usados (descuento o premio)
  centavos?: number; // valor en pesos del descuento o saldo usado
  staff?: string;
  tipo?: "canje" | "vencimiento"; // vencimiento: el sistema quitó saldo vencido
  undoneAt?: string;
  undoneBy?: string;
}

export interface Customer {
  id: string;
  businessId: string;
  code: string;
  name: string;
  phone: string;
  birthday: string; // "MM-DD"
  joinedAt: string;
  acceptedPrivacy: boolean;
  stamps: number; // sellos o puntos actuales
  saldoCentavos: number; // cashback disponible
  // Premios de tramo ya entregados en esta tarjeta (las visitas en que caen).
  // Se reinician cuando la tarjeta se cierra.
  premiosUsados?: number[];
  // Dónde lo atendieron la primera vez.
  sucursalId?: string;
  // El aviso que hoy lleva SU tarjeta, solo suya ("te falta un sello"). Gana
  // sobre la promo general del negocio: lo personal interesa más.
  aviso?: { texto: string; hasta: string; enviado: string };
}

export interface CustomerPackage {
  id: string;
  customerId: string;
  packageId: string;
  name: string;
  total: number;
  remaining: number;
  purchasedAt: string;
  expiresAt: string;
}

export interface Review {
  id: string;
  businessId: string;
  customerId?: string;
  at: string;
  rating: number;
  comment?: string;
  sentToGoogle: boolean;
  resolvedAt?: string;
}

export type ContactReason =
  | "cumpleanos"
  | "te-extranamos"
  | "cerca-premio"
  | "bienvenida"
  | "queja"
  | "paquete-bajo"
  | "paquete-vence"
  | "saldo-vence"
  | "otro";

export interface ContactLog {
  id: string;
  customerId: string;
  at: string;
  channel: "whatsapp" | "tarjeta";
  reason: ContactReason;
  by: string;
}

// "abrir" = se abrió la página del local (el toque al stand)
export type TapButton = "abrir" | "menu" | "servicios" | "wifi" | "unirme" | "opinar" | "ubicacion" | "redes" | "agendar";

export interface TapEvent {
  businessId: string;
  at: string;
  button: TapButton;
}

// Base completa (todos los negocios).
export interface FullDB {
  version: number;
  activeBusinessId: string;
  businesses: Business[];
  customers: Customer[];
  visits: Visit[];
  redemptions: Redemption[];
  packages: CustomerPackage[];
  reviews: Review[];
  contacts: ContactLog[];
  taps: TapEvent[];
}

// Vista de un solo negocio: lo que ven las pantallas.
export interface DB {
  business: Business;
  customers: Customer[];
  visits: Visit[]; // sin movimientos deshechos
  allVisits: Visit[]; // incluye deshechos, para auditoría
  redemptions: Redemption[];
  packages: CustomerPackage[];
  reviews: Review[];
  contacts: ContactLog[];
  taps: TapEvent[];
}

// ---------------------------------------------------------------------------
// Sellar en grupo
// ---------------------------------------------------------------------------

/** Cómo le fue a cada renglón de la lista. */
export type LoteResultado =
  | "sellado"
  | "no_encontrado"
  | "invalido"
  | "repetido"
  | "ya_en_lote"
  | "ya_hoy"
  | "rechazado";

/** Lo que contestan `lote_revisar` y `lote_sellar`. */
export interface LoteRespuesta {
  ok: boolean;
  motivo?: string;
  lote_id?: string | null;
  lote?: string;
  atendio?: string;
  cuenta?: Partial<Record<LoteResultado, number>>;
  detalle?: { crudo: string; e164: string | null; resultado: LoteResultado; nombre: string | null }[];
  /** Solo al deshacer. */
  quitados?: number;
  intactos?: number;
}

/** Un lote en el historial. */
export interface LoteFila {
  id: string;
  nombre: string;
  creado_en: string;
  creado_por: string;
  sellados: number;
  no_encontrados: number;
  invalidos: number;
  otros: number;
  deshecho_en: string | null;
  deshecho_por: string | null;
}

/** Un renglón guardado, para el resumen y el detalle. */
export interface LoteRenglon {
  crudo: string;
  e164: string | null;
  nombre: string | null;
  resultado: LoteResultado;
  motivo: string | null;
  sin_deshacer: string | null;
  deshecho_en: string | null;
}
