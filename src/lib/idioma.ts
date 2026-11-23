"use client";

// Español o inglés en la página del cliente.
//
// Solo se traduce lo que escribimos nosotros. Lo que escribió el dueño —el
// nombre del local, el premio, la unidad que usa ("consulta", "corte")— se
// queda como él lo puso: es su voz, y traducírsela sería inventarle palabras.
//
// La elección se guarda en el navegador. Se lee con useSyncExternalStore y no
// con un efecto: así el servidor y el navegador pintan lo mismo en el primer
// cuadro y no hay parpadeo.

import { useCallback, useSyncExternalStore } from "react";

export type Idioma = "es" | "en";

const LLAVE = "cadencia.idioma";
const oyentes = new Set<() => void>();

function suscribir(fn: () => void) {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}

function leer(): Idioma {
  try {
    return localStorage.getItem(LLAVE) === "en" ? "en" : "es";
  } catch {
    return "es";
  }
}

export function useIdioma(): [Idioma, (v: Idioma) => void] {
  const idioma = useSyncExternalStore(suscribir, leer, () => "es" as Idioma);
  const poner = useCallback((v: Idioma) => {
    try {
      localStorage.setItem(LLAVE, v);
    } catch {
      // Un navegador sin almacenamiento igual cambia de idioma, solo que no
      // se acuerda la próxima vez.
    }
    oyentes.forEach((fn) => fn());
  }, []);
  return [idioma, poner];
}

type Textos = typeof ES;

export const ES = {
  obten: "Obtén tu tarjeta",
  llena: "Llena tus datos, toma 10 segundos.",
  nombre: "¿Cómo te llamas?",
  nombrePista: "Tu nombre",
  celular: "Tu celular",
  celularPista: "Para encontrar tu tarjeta si cambias de teléfono",
  cumple: "Tu cumpleaños",
  cumplePista: "Te tenemos un regalo ese día",
  dia: "Día",
  mes: "Mes",
  aceptoA: "Acepto el",
  aviso: "aviso de privacidad",
  aceptoB: (negocio: string) => `de ${negocio} y que me escriban por WhatsApp sobre mi tarjeta.`,
  boton: "Obtener mi tarjeta",
  botonEspera: "Un momento…",
  asiSeVe: "Así se va a ver en tu celular",
  tuNombre: "Tu nombre",
  errNombre: "Escribe tu nombre",
  errTel10: "Tu celular debe tener 10 dígitos",
  errTel: "Escribe tu número completo",
  errCumple: "Elige día y mes",
  errAviso: "Necesitamos tu permiso para guardar tu tarjeta",
  yaTienes: (nombre: string) => `Ya tienes tarjeta, ${nombre}`,
  yaTienesPie: (negocio: string) => `Ese número ya está registrado en ${negocio}. Confirma que es tuyo para ver tus sellos.`,
  meses: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
};

export const EN: Textos = {
  obten: "Get your card",
  llena: "Fill in your details, it takes 10 seconds.",
  nombre: "What's your name?",
  nombrePista: "Your name",
  celular: "Your mobile",
  celularPista: "So we can find your card if you change phones",
  cumple: "Your birthday",
  cumplePista: "We have a gift for you that day",
  dia: "Day",
  mes: "Month",
  aceptoA: "I accept the",
  aviso: "privacy notice",
  aceptoB: (negocio: string) => `of ${negocio}, and messages about my card on WhatsApp.`,
  boton: "Get my card",
  botonEspera: "One moment…",
  asiSeVe: "This is how it will look on your phone",
  tuNombre: "Your name",
  errNombre: "Write your name",
  errTel10: "Your mobile needs 10 digits",
  errTel: "Write your full number",
  errCumple: "Pick a day and a month",
  errAviso: "We need your permission to save your card",
  yaTienes: (nombre: string) => `You already have a card, ${nombre}`,
  yaTienesPie: (negocio: string) => `That number is already registered at ${negocio}. Confirm it's yours to see your stamps.`,
  meses: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

export const textos = (idioma: Idioma): Textos => (idioma === "en" ? EN : ES);
