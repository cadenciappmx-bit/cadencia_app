"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HeroPhone } from "@/components/landing/HeroPhone";
import { montar } from "./interacciones";
import "./portada.css";

type Props = { cuentaHref: string; cuentaLabel: string; registroHref: string };

export default function Portada({
  cuentaHref,
  cuentaLabel,
  registroHref,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDialogElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (root.current) return montar(root.current);
  }, []);
  return (
    <>
      <div className="cadenciaV3 siempre-claro" ref={root}>
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", width: 0, height: 0 }}
          aria-hidden="true"
        >
          <defs>
            <symbol id="arrow" viewBox="0 0 24 24">
              <path d="M4 12h16m-7-7 7 7-7 7" />
            </symbol>
            <symbol id="cup" viewBox="0 0 24 24">
              <path d="M3 9h14v4a7 7 0 0 1-14 0zM17 10h1.8a3 3 0 0 1 0 6H17M3 21h15M7 6c-2-2 1-2 0-4m5 4c-2-2 1-2 0-4" />
            </symbol>
            <symbol id="cut" viewBox="0 0 24 24">
              <circle cx="5.5" cy="6" r="3.5" />
              <circle cx="5.5" cy="18" r="3.5" />
              <path d="m8 8 13 12M8 16 21 4" />
            </symbol>
            <symbol id="spa" viewBox="0 0 24 24">
              <path d="M12 20C3 20 2 13 2 8c6 1 10 6 10 12zm0 0c9 0 10-7 10-12-6 1-10 6-10 12zM7.5 10C8 7 10 4 12 2c2 2 4 5 4.5 8" />
            </symbol>
            <symbol id="plus" viewBox="0 0 24 24">
              <path d="M5 12h14M12 5v14" />
            </symbol>
            <symbol id="redo" viewBox="0 0 24 24">
              <path d="M4 5v6h6M4 11a8 8 0 1 1 2 7" />
            </symbol>
            <symbol id="close" viewBox="0 0 24 24">
              <path d="M5 5l14 14M5 19 19 5" />
            </symbol>
            <symbol id="check" viewBox="0 0 24 24">
              <path d="m5 12 4 4L19 6" />
            </symbol>
          </defs>
        </svg>
        <div className="bar">
          <div className="shell">
            <header>
              <a href="#top" className="brand">
                <svg viewBox="0 0 36 36" aria-hidden="true">
                  <g fill="currentColor">
                    <circle cx="31" cy="13.4" r="1.55" />
                    <circle cx="21.5" cy="5" r="2" />
                    <circle cx="9.5" cy="6.5" r="2.6" />
                    <circle cx="4.5" cy="18" r="3.1" />
                    <circle cx="11.8" cy="29" r="3.9" />
                    <circle cx="26.7" cy="27" r="5" fill="#f4bb63" />
                  </g>
                </svg>
                cadencia
              </a>
              <nav id="nav" aria-label="Navegación">
                <a href="#como-funciona">Cómo funciona</a>
                <a href="#giros">Por giro</a>
                <a href="#ruta">Cómo empezar</a>
                <a href="#planes">Planes</a>
                <a href="#preguntas">Preguntas</a>
                <Link className="solo" href={cuentaHref}>
                  {cuentaLabel}
                </Link>
              </nav>
              <div className="links">
                <Link href={cuentaHref}>{cuentaLabel}</Link>
                <a className="pill" href="#contacto">
                  <span className="wide">Agenda tu llamada</span>
                  <span className="short">Agendar</span>{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </a>
                <button
                  aria-label="Menú"
                  className="menu"
                  aria-expanded="false"
                  aria-controls="nav"
                >
                  <svg viewBox="0 0 24 24">
                    <path d="M4 8h16M4 16h16" />
                  </svg>
                </button>
              </div>
            </header>
          </div>
        </div>
        <main>
          <div id="top">
            <div className="shell">
              <div className="mainHero">
                <section className="copy">
                  <div className="tag">Lealtad digital para tu negocio</div>
                  <h1>
                    Un toque y<br /> tus clientes
                    <br /> <em>regresan.</em>
                  </h1>
                  <p>
                    Premia cada visita con tu tarjeta digital. Descubre quién
                    dejó de venir e invítalo a volver por WhatsApp.
                  </p>
                  <div className="actions">
                    <button className="primary" id="design">
                      Diseñar mi tarjeta{" "}
                      <svg>
                        <use href="#arrow" />
                      </svg>
                    </button>
                    <a className="secondary" href="#experiencia">
                      <span className="play">
                        <svg viewBox="0 0 16 16">
                          <path d="M4 2 14 8 4 14Z" />
                        </svg>
                      </span>
                      Ver demo
                    </a>
                  </div>
                  <div className="wallet">
                    <svg viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <use href="#check" />
                    </svg>
                    Tus clientes no tienen que descargar ninguna app
                  </div>
                </section>
                <section
                  className="editor"
                  aria-label="Editor de tarjeta de lealtad"
                >
                  <div className="orbits" aria-hidden="true">
                    <svg viewBox="0 0 1000 1000">
                      <defs>
                        <linearGradient
                          id="fade"
                          x1="0"
                          y1="0"
                          x2="0.9"
                          y2="0.5"
                        >
                          <stop stopColor="white" stopOpacity=".03" />
                          <stop
                            offset="1"
                            stopColor="white"
                            stopOpacity=".96"
                          />
                        </linearGradient>
                        <mask id="mask">
                          <rect
                            width="1000"
                            height="1000"
                            fill="url(#fade)"
                            stroke="none"
                          />
                        </mask>
                      </defs>
                      <g mask="url(#mask)">
                        <circle cx="500" cy="500" r="308" />
                        <circle cx="500" cy="500" r="365" />
                        <circle cx="500" cy="500" r="422" />
                        <circle cx="500" cy="500" r="479" />
                        <circle cx="500" cy="500" r="536" />
                        <g fill="#f8c16b" stroke="none">
                          <circle cx="794" cy="302" r="0" />
                          <circle cx="808" cy="500" r="4" />
                          <circle cx="274" cy="291" r="3" />
                          <circle cx="842" cy="372.5" r="2.8" />
                          <circle cx="141" cy="566" r="3.2" />
                        </g>
                      </g>
                    </svg>
                  </div>
                  <div className="stage">
                    <div className="pass">
                      <canvas
                        id="card"
                        width="1600"
                        height="976"
                        role="img"
                        aria-label="Tarjeta de Café Nogal"
                      ></canvas>
                    </div>
                    <button className="stamp" id="stampButton">
                      <span>
                        <svg>
                          <use id="sign" href="#plus" />
                        </svg>
                      </span>
                      <span id="add">Añadir sello</span>
                    </button>
                  </div>
                  <button id="showWallet" className="viewWallet">
                    <span className="wicon" aria-hidden="true"></span>Ver en
                    Apple Wallet{" "}
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </button>
                  <div id="slot">
                    <div className="panel">
                      <div
                        className="modes"
                        role="group"
                        aria-label="Giro de tu negocio"
                      >
                        <button data-kind="0" aria-pressed="true">
                          <svg>
                            <use href="#cup" />
                          </svg>
                          Cafetería
                        </button>
                        <button data-kind="1" aria-pressed="false">
                          <svg>
                            <use href="#cut" />
                          </svg>
                          Barbería
                        </button>
                        <button data-kind="2" aria-pressed="false">
                          <svg>
                            <use href="#spa" />
                          </svg>
                          Estética
                        </button>
                        <button data-kind="3" aria-pressed="false">
                          Florería
                        </button>
                        <button data-kind="4" aria-pressed="false">
                          Autolavado
                        </button>
                        <button data-kind="5" aria-pressed="false">
                          Detailer
                        </button>
                      </div>
                      <div className="row">
                        <div className="field">
                          <label htmlFor="name">Nombre del negocio</label>
                          <div className="group">
                            <input
                              type="text"
                              id="name"
                              maxLength={26}
                              autoComplete="off"
                              defaultValue="Café Nogal"
                              placeholder="Tu negocio"
                            />
                            <svg viewBox="0 0 24 24">
                              <path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1zM14 6l5 5" />
                            </svg>
                          </div>
                        </div>
                        <div>
                          <span className="label">Color</span>
                          <div
                            className="shades"
                            role="group"
                            aria-label="Color de la tarjeta"
                          ></div>
                        </div>
                        <div>
                          <span className="label">Sellos</span>
                          <div className="step">
                            <button id="minus" aria-label="Quitar un espacio">
                              −
                            </button>
                            <span id="count">8</span>
                            <button id="more" aria-label="Agregar un espacio">
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div
                    className="visually"
                    aria-live="polite"
                    id="status"
                  ></div>
                </section>
              </div>
              <div className="bottom">
                <span>
                  <svg viewBox="0 0 24 24">
                    <path d="M4 9v11h16V9M2 9l2-6h16l2 6M2 9q2.5 5 5 0 2.5 5 5 0 2.5 5 5 0 2.5 5 5 0M10 20v-6h4v6" />
                  </svg>
                  Capacitación incluida
                </span>
                <i></i>
                <span>
                  <svg viewBox="0 0 24 24">
                    <path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM21 15v3m-5 3h5" />
                  </svg>
                  Stands NFC y QR
                </span>
                <i></i>
                <span>
                  <svg viewBox="0 0 24 24">
                    <rect x="2" y="6" width="20" height="14" rx="3" />
                    <path d="M3 7V5l15-3v4M22 11h-6a2 2 0 0 0 0 4h6" />
                  </svg>
                  Apple y Google Wallet
                </span>
                <i></i>
                <span>
                  <svg viewBox="0 0 24 24">
                    <path d="M4 17 3 21l5-1A9 9 0 1 0 4 17Z" />
                    <path d="M8 8q0 7 8 8M8 8l2 2M16 16l-2-2" />
                  </svg>
                  Seguimiento por WhatsApp
                </span>
              </div>
            </div>
          </div>
          <section id="como-funciona" className="section paper">
            <div className="shell split">
              <figure className="photo sign">
                <Image
                  unoptimized
                  src="/cadencia-landing/local.jpg"
                  width={1254}
                  height={1254}
                  alt="Acrílico de Café Nogal con tecnología NFC y código QR en el mostrador"
                />
              </figure>
              <div className="story">
                <div className="tag">Cómo funciona</div>
                <h2>
                  Todo empieza en <em>el mostrador.</em>
                </h2>
                <p>
                  Tu cliente acerca su celular al acrílico o escanea el QR. En
                  segundos tiene tu menú, el Wi-Fi y su tarjeta de lealtad a la
                  mano.
                </p>
                <ul className="benefits">
                  <li>
                    <span>
                      <svg viewBox="0 0 24 24">
                        <rect x="6" y="2" width="12" height="20" rx="3" />
                        <path d="M10 5h4m-3 14h2" />
                      </svg>
                    </span>
                    <div>
                      <b>Sin instalar otra app</b>Guarda la tarjeta en Apple
                      Wallet o Google Wallet. También puede abrirla en el
                      navegador.
                    </div>
                  </li>
                  <li>
                    <span>
                      <svg viewBox="0 0 24 24">
                        <path d="M3 10h18v11H3zM2 7h20v4H2zM12 7v14m0-14C-1 7 8-4 12 7c4-11 13 0 0 0Z" />
                      </svg>
                    </span>
                    <div>
                      <b>Tú eliges cómo premiar</b>Sellos por visita, puntos por
                      compra, saldo en pesos o paquetes de sesiones.
                    </div>
                  </li>
                </ul>
                <a href="#experiencia" className="textbtn">
                  Probar una visita{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </a>
              </div>
            </div>
          </section>
          <section id="experiencia" className="section demoZone">
            <div className="shell">
              <div className="center">
                <div className="tag">Demo interactiva</div>
                <h2>
                  Una visita, <em>tres miradas.</em>
                </h2>
                <p>
                  Suma un sello en caja y mira qué cambia para el cliente y el
                  dueño.
                </p>
              </div>
              <div
                className="roles"
                role="group"
                aria-label="Elige una pantalla"
              >
                <button aria-pressed="true">Cliente</button>
                <button aria-pressed="false">Personal</button>
                <button aria-pressed="false">Dueño</button>
              </div>
              <div className="phones">
                <article className="role active">
                  <h3>
                    01 <span>Cliente</span>
                  </h3>
                  <div className="phone">
                    <div className="glass">
                      <div className="screen">
                        <div className="micro">MI TARJETA</div>
                        <strong>Café Nogal</strong>
                        <canvas
                          id="tiny"
                          width="960"
                          height="586"
                          aria-label="Tarjeta de muestra de Café Nogal"
                          role="img"
                        ></canvas>
                        <div className="ticket">
                          <b id="leftCount">Te faltan 2 sellos</b>
                          <small id="leftSub">
                            Junta 8 y disfruta un café gratis.
                          </small>
                          <div className="meter">
                            <i></i>
                          </div>
                        </div>
                        <button id="buy">
                          Pasar a caja{" "}
                          <svg>
                            <use href="#arrow" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="role">
                  <h3>
                    02 <span>Personal</span>
                  </h3>
                  <div className="phone">
                    <div className="glass">
                      <div className="screen">
                        <div className="micro">CAJA · CAFÉ NOGAL</div>
                        <strong>Registrar visita</strong>
                        <div className="ticket customer">
                          <div className="avatar">SL</div>
                          <b>Sofía López</b>
                          <small>Cliente desde marzo</small>
                          <div id="tally">6 / 8</div>
                          <small>Sellos acumulados</small>
                        </div>
                        <button id="register">
                          Sumar un sello{" "}
                          <svg>
                            <use href="#plus" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="role">
                  <h3>
                    03 <span>Dueño</span>
                  </h3>
                  <div className="phone">
                    <div className="glass">
                      <div className="screen">
                        <div className="micro">CAFÉ NOGAL · RESUMEN</div>
                        <strong>Hoy</strong>
                        <div className="stats">
                          <div>
                            <b id="visits">24</b>Visitas
                          </div>
                          <div>
                            <b id="returns">16</b>Volvieron
                          </div>
                        </div>
                        <div className="ticket follow">
                          <small>PARA HOY</small>
                          <b id="who">Sofía López</b>
                          <small id="reason">Hace 10 días que no viene.</small>
                          <div id="message">
                            ¡Hola, Sofía! ¿Se te antoja tu latte de siempre?
                          </div>
                        </div>
                        <button id="compose">
                          Ver mensaje{" "}
                          <svg>
                            <use href="#arrow" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
              <div className="demoEnd">
                <span id="log" aria-live="polite">
                  Simulación con datos de ejemplo.
                </span>
                <button id="reset">
                  <svg>
                    <use href="#redo" />
                  </svg>{" "}
                  Reiniciar
                </button>
              </div>
              <a
                className="textbtn"
                href="/demo"
                target="_blank"
                rel="noopener"
              >
                Abrir la demo completa{" "}
                <svg>
                  <use href="#arrow" />
                </svg>
              </a>
              <button
                className="live"
                onClick={() => {
                  setLive(true);
                  phone.current?.showModal();
                }}
              >
                Probar la app aquí
              </button>
            </div>
          </section>
          <section id="giros" className="paper section">
            <div className="shell">
              <div className="headrow">
                <div>
                  <div className="tag">Por giro</div>
                  <h2>
                    ¿Qué haría volver a <em>tu cliente?</em>
                  </h2>
                </div>
                <div className="arrows">
                  <button aria-label="Giro anterior" id="prev">
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </button>
                  <button aria-label="Siguiente giro" id="next">
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="newlist" aria-label="Ver otros ejemplos">
                <button data-ex="3">Florerías</button>
                <button data-ex="4">Autolavados</button>
                <button data-ex="5">Detailers</button>
                <button data-ex="6">Restaurantes</button>
                <button data-ex="7">Gimnasios</button>
                <button data-ex="8">Consultorios</button>
              </div>
              <div
                className="gallery"
                aria-label="Ejemplos de programas por giro"
                tabIndex={0}
              ></div>
              <div className="rail" aria-hidden="true">
                <div></div>
              </div>
              <div className="other">
                ¿Tienes otro tipo de negocio?{" "}
                <a href="#contacto" className="textbtn" data-sector="Otro">
                  Platiquemos{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </a>
              </div>
            </div>
          </section>
          <section id="ruta" className="section night">
            <div className="shell split">
              <div className="story">
                <div className="tag">Tu ruta de inicio</div>
                <h2>
                  Cómo empezar con <em>Cadencia.</em>
                </h2>
                <ol className="route">
                  <li>
                    <b>Conocemos tu negocio</b>Platicamos 15 minutos sobre tus
                    clientes y cómo hacer que regresen más seguido.
                  </li>
                  <li>
                    <b>Elegimos tu premio</b>Te recomendamos una recompensa y
                    cuántas visitas o compras pedir para ganarla.
                  </li>
                  <li>
                    <b>Armamos tu tarjeta</b>La dejamos lista con tu logo, tus
                    colores y las reglas de tu programa.
                    <span>Nosotros lo hacemos</span>
                  </li>
                  <li>
                    <b>Capacitación y arranque</b>Recibes tu acrílico, te
                    enseñamos a usar el panel y practicamos con tu equipo. Tus
                    clientes se registran solos.
                  </li>
                </ol>
                <a className="primary" href="#contacto">
                  Agenda tu llamada{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </a>
              </div>
              <figure className="photo team">
                <Image
                  unoptimized
                  src="/cadencia-landing/equipo.jpg"
                  width={1122}
                  height={1402}
                  alt="Una barista aprende a registrar las visitas en su panel junto al equipo de Cadencia"
                />
              </figure>
            </div>
          </section>
          <section className="paper section" id="planes">
            <div className="shell">
              <div className="center">
                <div className="tag">Planes</div>
                <h2>
                  Elige cómo quieres <em>empezar.</em>
                </h2>
                <p>
                  Cobro mensual en pesos mexicanos. En tu visita te cotizamos el
                  plan y el pago único de instalación, que incluye los
                  acrílicos, la configuración y la capacitación.
                </p>
              </div>
              <div className="plans">
                <article>
                  <h3>Esencial</h3>
                  <p>Para premiar a tus clientes desde la primera visita.</p>
                  <ul>
                    <li>Tu página con menú, servicios y Wi-Fi</li>
                    <li>Tarjeta digital y escáner para tu equipo</li>
                    <li>Directorio de clientes y panel</li>
                    <li>Opiniones privadas y enlace a Google</li>
                  </ul>
                  <a href="#contacto" data-plan="Esencial">
                    Cotizar Esencial{" "}
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </a>
                </article>
                <article className="featured">
                  <div className="rec">Recomendado</div>
                  <h3>Completo</h3>
                  <p>
                    Para saber a quién escribirle y cuándo invitarlo a volver.
                  </p>
                  <ul>
                    <li>Todo lo de Esencial</li>
                    <li>Vista Hoy y mensajes para WhatsApp</li>
                    <li>Avisos automáticos y vencimientos</li>
                    <li>Resumen semanal y referidos</li>
                  </ul>
                  <a href="#contacto" data-plan="Completo">
                    Cotizar Completo{" "}
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </a>
                </article>
                <article>
                  <h3>Multisucursal</h3>
                  <p>Para coordinar distintos locales desde un solo lugar.</p>
                  <ul>
                    <li>Todo lo de Completo</li>
                    <li>Varias sucursales en un panel</li>
                    <li>Acceso de consulta para tu agencia</li>
                    <li>Exportación de datos</li>
                  </ul>
                  <a href="#contacto" data-plan="Multisucursal">
                    Cotizar mis locales{" "}
                    <svg>
                      <use href="#arrow" />
                    </svg>
                  </a>
                </article>
              </div>
            </div>
          </section>
          <section className="paper section" id="preguntas">
            <div className="shell faq">
              <div>
                <div className="tag">Preguntas frecuentes</div>
                <h2>
                  Antes de <em>empezar.</em>
                </h2>
                <a className="textbtn" href="/soporte">
                  Visitar soporte{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </a>
              </div>
              <div>
                <details open>
                  <summary>¿Mis clientes necesitan descargar una app?</summary>
                  <p>
                    No. Pueden abrir tu página con el NFC del acrílico o la
                    cámara del celular. La tarjeta funciona en el navegador y
                    también se puede guardar en Apple Wallet o Google Wallet.
                  </p>
                </details>
                <details>
                  <summary>¿Y si alguien llega sin celular?</summary>
                  <p>
                    Tu equipo puede encontrar su ficha con el número de teléfono
                    en caja y registrar la visita. También puedes usar una
                    tarjeta física.
                  </p>
                </details>
                <details>
                  <summary>¿Quién manda los mensajes de WhatsApp?</summary>
                  <p>
                    Tú decides a quién contactar. En el plan Completo, la vista
                    Hoy te muestra cumpleaños, saldos por vencer y clientes que
                    llevan tiempo sin volver. Revisas el mensaje sugerido y lo
                    envías desde tu WhatsApp.
                  </p>
                </details>
                <details>
                  <summary>¿Qué evita que se dupliquen los sellos?</summary>
                  <p>
                    Cada integrante de tu equipo usa su PIN. Puedes definir un
                    monto mínimo, controlar tickets repetidos y revisar quién
                    registró o deshizo cada movimiento.
                  </p>
                </details>
                <details>
                  <summary>¿Puedo cambiar el premio más adelante?</summary>
                  <p>
                    Sí. Puedes ajustar la recompensa, cambiar entre sellos,
                    puntos y saldo en pesos, y decidir si los beneficios tienen
                    fecha de vencimiento.
                  </p>
                </details>
                <details>
                  <summary>¿Qué incluye la instalación?</summary>
                  <p>
                    Configuramos tu página y tarjeta, preparamos los acrílicos
                    con NFC y QR y capacitamos a tu equipo. La instalación tiene
                    un costo único adicional a la mensualidad. En Hermosillo
                    ofrecemos atención presencial.
                  </p>
                </details>
                <details>
                  <summary>¿Puedo probarlo antes de elegir un plan?</summary>
                  <p>
                    Sí. Entra a la{" "}
                    <a href="/demo" target="_blank" rel="noopener">
                      demo con tres teléfonos
                    </a>{" "}
                    para crear una tarjeta de prueba y ver cómo se registra una
                    visita.
                  </p>
                </details>
              </div>
            </div>
          </section>
          <section className="section night" id="contacto">
            <div className="shell split">
              <div className="story">
                <div className="tag">Una llamada de 15 minutos</div>
                <h2>
                  Hablemos de <em>tu negocio.</em>
                </h2>
                <p>
                  Cuéntanos qué vendes y cada cuánto regresa tu cliente. Te
                  ayudamos a elegir el premio y el plan para empezar.
                </p>
                <a href="mailto:soporte@appcadencia.com" className="email">
                  soporte@appcadencia.com
                </a>
                <Link className="altaDirecta" href={registroHref}>
                  {registroHref === "/alta"
                    ? "Dar de alta mi negocio"
                    : "Crear mi cuenta"}{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </Link>
              </div>
              <form id="lead">
                <h3>Agenda tu llamada</h3>
                <label htmlFor="shop">Nombre de tu negocio</label>
                <input
                  id="shop"
                  autoComplete="organization"
                  placeholder="Ej. Café Nogal"
                  type="text"
                  maxLength={65}
                  required
                />
                <div className="fields">
                  <div>
                    <label htmlFor="sector">Giro</label>
                    <select id="sector"></select>
                  </div>
                  <div>
                    <label htmlFor="plan">Plan</label>
                    <select id="plan">
                      <option>Por definir</option>
                      <option>Esencial</option>
                      <option>Completo</option>
                      <option>Multisucursal</option>
                    </select>
                  </div>
                </div>
                <label htmlFor="when">
                  ¿Cuándo te viene bien? <span>(opcional)</span>
                </label>
                <input
                  type="text"
                  id="when"
                  placeholder="Ej. El martes por la mañana"
                  maxLength={90}
                />
                <label className="attach" hidden>
                  <input type="checkbox" id="include" /> Incluir los detalles de
                  mi tarjeta
                </label>
                <button type="submit" className="primary">
                  Preparar mi correo{" "}
                  <svg>
                    <use href="#arrow" />
                  </svg>
                </button>
                <p>
                  Revisa y envía la solicitud desde tu correo. Te responderemos
                  para confirmar el horario.
                </p>
              </form>
            </div>
          </section>
        </main>
        <footer>
          <div className="shell">
            <a href="#top" className="brand">
              <svg viewBox="0 0 36 36" aria-hidden="true">
                <g fill="currentColor">
                  <circle cx="31" cy="13.4" r="1.55" />
                  <circle cx="21.5" cy="5" r="2" />
                  <circle cx="9.5" cy="6.5" r="2.6" />
                  <circle cx="4.5" cy="18" r="3.1" />
                  <circle cx="11.8" cy="29" r="3.9" />
                  <circle cx="26.7" cy="27" r="5" fill="#f4bb63" />
                </g>
              </svg>
              cadencia
            </a>
            <div className="foot">
              <a href="#top">Diseñar tarjeta</a>
              <Link href={registroHref}>
                {registroHref === "/alta"
                  ? "Dar de alta mi negocio"
                  : "Crear cuenta"}
              </Link>
              <Link href={cuentaHref}>{cuentaLabel}</Link>
              <Link href="/soporte">Soporte</Link>
              <Link href="/privacidad">Privacidad</Link>
            </div>
          </div>
        </footer>
        <dialog id="case" aria-labelledby="caseTitle">
          <button className="close" aria-label="Cerrar" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <div className="tag">Ejemplo por giro</div>
          <h2 id="caseTitle"></h2>
          <div className="scenario"></div>
          <button id="useCase" className="primary">
            Quiero algo así{" "}
            <svg>
              <use href="#arrow" />
            </svg>
          </button>
          <button id="template" className="textbtn">
            Probar este diseño{" "}
            <svg>
              <use href="#arrow" />
            </svg>
          </button>
        </dialog>
        <dialog id="letter" aria-labelledby="letterTitle">
          <button className="close" aria-label="Cerrar" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <h2 id="letterTitle">Tu solicitud</h2>
          <p>Para soporte@appcadencia.com</p>
          <textarea
            id="bodyMail"
            aria-label="Texto editable del correo"
            rows={9}
          ></textarea>
          <a
            className="primary"
            id="sendMail"
            href="mailto:soporte@appcadencia.com"
          >
            Abrir mi correo{" "}
            <svg>
              <use href="#arrow" />
            </svg>
          </a>
          <button className="textbtn" id="copyText">
            Copiar mensaje
          </button>
          <p aria-live="polite" id="copyStatus">
            El horario queda pendiente hasta recibir confirmación.
          </p>
        </dialog>
        <dialog id="messageView" aria-labelledby="sampleTitle">
          <button className="close" aria-label="Cerrar" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <h2 id="sampleTitle">Mensaje sugerido</h2>
          <blockquote></blockquote>
          <p>
            En tu negocio puedes editar el mensaje y enviarlo desde WhatsApp.
            Esta simulación no envía mensajes.
          </p>
          <button className="primary" data-close>
            Volver a la demo
          </button>
        </dialog>
        <dialog aria-labelledby="title">
          <button className="close" aria-label="Cerrar" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <h2 id="title">Diseña tu tarjeta</h2>
          <canvas
            id="large"
            width="1600"
            height="976"
            role="img"
            aria-label="Tu diseño"
          ></canvas>
          <button id="insideWallet" className="viewWallet">
            <span className="wicon" aria-hidden="true"></span>Ver en Apple
            Wallet{" "}
            <svg>
              <use href="#arrow" />
            </svg>
          </button>
          <div id="detail"></div>
          <div className="row">
            <div className="field">
              <label htmlFor="reward">Premio al completar la tarjeta</label>
              <input
                id="reward"
                type="text"
                maxLength={28}
                autoComplete="off"
              />
            </div>
            <button className="minor" id="upload">
              + Subir logo
            </button>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              id="logo"
            />
          </div>
          <button className="primary" id="save">
            Descargar muestra{" "}
            <svg viewBox="0 0 24 24">
              <path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5" />
            </svg>
          </button>
          <button id="bring" className="textbtn">
            Quiero esta tarjeta para mi negocio{" "}
            <svg>
              <use href="#arrow" />
            </svg>
          </button>
          <p>
            Vista previa en PNG. El logo solo se usa en esta sesión.{" "}
            <button id="openImage">Abrir imagen para guardar</button>
          </p>
        </dialog>
        <dialog id="png" aria-label="Muestra de la tarjeta">
          <button className="close" aria-label="Cerrar imagen" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <h2>Tu tarjeta</h2>
          <div id="outImage"></div>
          <p>
            Mantén presionada la imagen o haz clic derecho sobre ella para
            guardarla.
          </p>
        </dialog>
        <dialog id="previewWallet" aria-labelledby="wpTitle">
          <button className="close" aria-label="Cerrar vista previa" data-close>
            <svg>
              <use href="#close" />
            </svg>
          </button>
          <h2 id="wpTitle">Vista en Apple Wallet</h2>
          <div className="walletFrame">
            <div className="wStatus">
              9:41
              <svg viewBox="0 0 64 14">
                <path
                  d="M2 12v-1m4 1V8m4 4V5m4 7V2m7 3q7-6 14 0m-12 3q5-4 10 0m-8 3q3-3 6 0"
                  strokeWidth="2.6"
                />
                <rect x="41" y="2" width="20" height="10" rx="3" />
                <path d="M63 6v2M45 7h12" strokeWidth="4" />
              </svg>
            </div>
            <div className="wBar">
              <span>Wallet</span>
              <i aria-hidden="true">•••</i>
            </div>
            <div className="wPass">
              <div className="wHead">
                <canvas width="120" height="120" id="wLogo"></canvas>
                <b id="wName"></b>
                <div>
                  <small id="wUnit">Sellos</small>
                  <span id="wCount"></span>
                </div>
              </div>
              <canvas
                width="1125"
                height="432"
                id="wStrip"
                aria-label="Avance y sellos de ejemplo"
                role="img"
              ></canvas>
              <div className="wFields">
                <div>
                  <small>Recompensa</small>
                  <span id="wReward"></span>
                </div>
                <div>
                  <small>Titular</small>Sofía
                </div>
              </div>
              <div className="wCode">
                <svg aria-hidden="true" viewBox="0 0 33 33">
                  <path d="M4 4h1v1h-1zM5 4h1v1h-1zM6 4h1v1h-1zM7 4h1v1h-1zM8 4h1v1h-1zM9 4h1v1h-1zM10 4h1v1h-1zM12 4h1v1h-1zM13 4h1v1h-1zM16 4h1v1h-1zM18 4h1v1h-1zM19 4h1v1h-1zM22 4h1v1h-1zM23 4h1v1h-1zM24 4h1v1h-1zM25 4h1v1h-1zM26 4h1v1h-1zM27 4h1v1h-1zM28 4h1v1h-1zM4 5h1v1h-1zM10 5h1v1h-1zM13 5h1v1h-1zM14 5h1v1h-1zM15 5h1v1h-1zM19 5h1v1h-1zM20 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM7 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM15 6h1v1h-1zM16 6h1v1h-1zM17 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM25 6h1v1h-1zM26 6h1v1h-1zM28 6h1v1h-1zM4 7h1v1h-1zM6 7h1v1h-1zM7 7h1v1h-1zM8 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM17 7h1v1h-1zM18 7h1v1h-1zM19 7h1v1h-1zM22 7h1v1h-1zM24 7h1v1h-1zM25 7h1v1h-1zM26 7h1v1h-1zM28 7h1v1h-1zM4 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1zM16 8h1v1h-1zM18 8h1v1h-1zM22 8h1v1h-1zM24 8h1v1h-1zM25 8h1v1h-1zM26 8h1v1h-1zM28 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM15 9h1v1h-1zM18 9h1v1h-1zM19 9h1v1h-1zM20 9h1v1h-1zM22 9h1v1h-1zM28 9h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM8 10h1v1h-1zM9 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM23 10h1v1h-1zM24 10h1v1h-1zM25 10h1v1h-1zM26 10h1v1h-1zM27 10h1v1h-1zM28 10h1v1h-1zM14 11h1v1h-1zM16 11h1v1h-1zM19 11h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM10 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM14 12h1v1h-1zM15 12h1v1h-1zM17 12h1v1h-1zM18 12h1v1h-1zM20 12h1v1h-1zM23 12h1v1h-1zM26 12h1v1h-1zM28 12h1v1h-1zM4 13h1v1h-1zM5 13h1v1h-1zM7 13h1v1h-1zM8 13h1v1h-1zM16 13h1v1h-1zM17 13h1v1h-1zM19 13h1v1h-1zM20 13h1v1h-1zM21 13h1v1h-1zM22 13h1v1h-1zM25 13h1v1h-1zM26 13h1v1h-1zM28 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM13 14h1v1h-1zM14 14h1v1h-1zM15 14h1v1h-1zM16 14h1v1h-1zM21 14h1v1h-1zM22 14h1v1h-1zM23 14h1v1h-1zM27 14h1v1h-1zM7 15h1v1h-1zM8 15h1v1h-1zM11 15h1v1h-1zM14 15h1v1h-1zM16 15h1v1h-1zM17 15h1v1h-1zM19 15h1v1h-1zM22 15h1v1h-1zM24 15h1v1h-1zM4 16h1v1h-1zM6 16h1v1h-1zM7 16h1v1h-1zM10 16h1v1h-1zM11 16h1v1h-1zM13 16h1v1h-1zM16 16h1v1h-1zM17 16h1v1h-1zM20 16h1v1h-1zM21 16h1v1h-1zM22 16h1v1h-1zM23 16h1v1h-1zM25 16h1v1h-1zM26 16h1v1h-1zM28 16h1v1h-1zM5 17h1v1h-1zM7 17h1v1h-1zM8 17h1v1h-1zM13 17h1v1h-1zM16 17h1v1h-1zM22 17h1v1h-1zM25 17h1v1h-1zM28 17h1v1h-1zM4 18h1v1h-1zM5 18h1v1h-1zM7 18h1v1h-1zM8 18h1v1h-1zM10 18h1v1h-1zM13 18h1v1h-1zM16 18h1v1h-1zM17 18h1v1h-1zM18 18h1v1h-1zM19 18h1v1h-1zM23 18h1v1h-1zM24 18h1v1h-1zM26 18h1v1h-1zM28 18h1v1h-1zM6 19h1v1h-1zM7 19h1v1h-1zM15 19h1v1h-1zM16 19h1v1h-1zM18 19h1v1h-1zM20 19h1v1h-1zM22 19h1v1h-1zM23 19h1v1h-1zM24 19h1v1h-1zM25 19h1v1h-1zM26 19h1v1h-1zM28 19h1v1h-1zM4 20h1v1h-1zM5 20h1v1h-1zM7 20h1v1h-1zM10 20h1v1h-1zM12 20h1v1h-1zM13 20h1v1h-1zM14 20h1v1h-1zM17 20h1v1h-1zM18 20h1v1h-1zM20 20h1v1h-1zM21 20h1v1h-1zM22 20h1v1h-1zM23 20h1v1h-1zM24 20h1v1h-1zM26 20h1v1h-1zM27 20h1v1h-1zM28 20h1v1h-1zM12 21h1v1h-1zM13 21h1v1h-1zM14 21h1v1h-1zM17 21h1v1h-1zM18 21h1v1h-1zM19 21h1v1h-1zM20 21h1v1h-1zM24 21h1v1h-1zM26 21h1v1h-1zM28 21h1v1h-1zM4 22h1v1h-1zM5 22h1v1h-1zM6 22h1v1h-1zM7 22h1v1h-1zM8 22h1v1h-1zM9 22h1v1h-1zM10 22h1v1h-1zM12 22h1v1h-1zM13 22h1v1h-1zM15 22h1v1h-1zM20 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM26 22h1v1h-1zM27 22h1v1h-1zM4 23h1v1h-1zM10 23h1v1h-1zM13 23h1v1h-1zM14 23h1v1h-1zM17 23h1v1h-1zM19 23h1v1h-1zM20 23h1v1h-1zM24 23h1v1h-1zM26 23h1v1h-1zM27 23h1v1h-1zM4 24h1v1h-1zM6 24h1v1h-1zM7 24h1v1h-1zM8 24h1v1h-1zM10 24h1v1h-1zM13 24h1v1h-1zM14 24h1v1h-1zM15 24h1v1h-1zM16 24h1v1h-1zM17 24h1v1h-1zM20 24h1v1h-1zM21 24h1v1h-1zM22 24h1v1h-1zM23 24h1v1h-1zM24 24h1v1h-1zM25 24h1v1h-1zM4 25h1v1h-1zM6 25h1v1h-1zM7 25h1v1h-1zM8 25h1v1h-1zM10 25h1v1h-1zM13 25h1v1h-1zM16 25h1v1h-1zM19 25h1v1h-1zM21 25h1v1h-1zM25 25h1v1h-1zM4 26h1v1h-1zM6 26h1v1h-1zM7 26h1v1h-1zM8 26h1v1h-1zM10 26h1v1h-1zM12 26h1v1h-1zM16 26h1v1h-1zM17 26h1v1h-1zM18 26h1v1h-1zM19 26h1v1h-1zM25 26h1v1h-1zM27 26h1v1h-1zM28 26h1v1h-1zM4 27h1v1h-1zM10 27h1v1h-1zM14 27h1v1h-1zM15 27h1v1h-1zM16 27h1v1h-1zM18 27h1v1h-1zM19 27h1v1h-1zM20 27h1v1h-1zM22 27h1v1h-1zM23 27h1v1h-1zM24 27h1v1h-1zM25 27h1v1h-1zM28 27h1v1h-1zM4 28h1v1h-1zM5 28h1v1h-1zM6 28h1v1h-1zM7 28h1v1h-1zM8 28h1v1h-1zM9 28h1v1h-1zM10 28h1v1h-1zM12 28h1v1h-1zM17 28h1v1h-1zM18 28h1v1h-1zM19 28h1v1h-1zM20 28h1v1h-1zM27 28h1v1h-1zM28 28h1v1h-1z" />
                </svg>
                <span>DEMO</span>
              </div>
            </div>
            <div className="wHint"></div>
          </div>
          <div className="walletBtns">
            <button id="wAdd" className="primary">
              Sumar sello
            </button>
            <button id="wEdit" className="minor">
              Editar tarjeta
            </button>
          </div>
          <p className="sub">
            Vista ilustrativa con datos de ejemplo. El QR es de muestra y el
            aspecto puede variar en iOS.
          </p>
        </dialog>
      </div>
      <dialog
        className="cv3-live"
        ref={phone}
        aria-label="Aplicación en modo demo"
        onClose={() => setLive(false)}
      >
        <button onClick={() => phone.current?.close()}>Cerrar demo</button>
        {live && <HeroPhone />}
      </dialog>
    </>
  );
}
