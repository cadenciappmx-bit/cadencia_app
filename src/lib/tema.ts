"use client";

// Claro, oscuro o el del sistema.
//
// Es una preferencia de quien mira, no un dato del negocio: vive en el
// navegador y no viaja a ninguna base. Lo único que hace es poner un
// atributo en <html>; de ahí en adelante todo el color lo resuelven los
// tokens de globals.css, que para eso están.
//
// Se lee con useSyncExternalStore y no con un efecto: así el servidor y el
// navegador pintan lo mismo en el primer cuadro y no hay parpadeo.

import { useCallback, useSyncExternalStore } from "react";

export type Tema = "claro" | "oscuro" | "sistema";

export const LLAVE_TEMA = "cadencia.tema";

const oyentes = new Set<() => void>();
let medio: MediaQueryList | null = null;

function avisar() {
  oyentes.forEach((f) => f());
}

function suscribir(fn: () => void) {
  oyentes.add(fn);
  // Si la elección es "sistema", hay que enterarse cuando el sistema cambia.
  if (!medio && typeof window !== "undefined" && window.matchMedia) {
    medio = window.matchMedia("(prefers-color-scheme: dark)");
    medio.addEventListener("change", () => {
      if (leer() === "sistema") aplicar("sistema");
      avisar();
    });
  }
  return () => {
    oyentes.delete(fn);
  };
}

function leer(): Tema {
  try {
    const v = localStorage.getItem(LLAVE_TEMA);
    return v === "oscuro" || v === "sistema" ? v : "claro";
  } catch {
    return "claro";
  }
}

/** Qué se ve de verdad con la elección puesta. */
export function esOscuro(t: Tema): boolean {
  if (t === "oscuro") return true;
  if (t === "claro") return false;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function aplicar(t: Tema) {
  const raiz = document.documentElement;
  const oscuro = esOscuro(t);
  raiz.dataset.tema = oscuro ? "oscuro" : "claro";
  // La barra del navegador del teléfono, del mismo color que el fondo.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", oscuro ? "#0d1626" : "#16233a");
}

/** Lo que de verdad se está viendo ahora mismo.
 *
 *  Se lee del atributo de <html>, que es donde queda la decisión ya tomada:
 *  es la única fuente que coincide con lo que pintó el navegador, incluso
 *  cuando la elección es "la del sistema". */
function leerEfectivo(): "claro" | "oscuro" {
  try {
    return document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro";
  } catch {
    return "claro";
  }
}

export function useTemaEfectivo(): "claro" | "oscuro" {
  return useSyncExternalStore(suscribir, leerEfectivo, () => "claro" as const);
}

export function useTema(): [Tema, (v: Tema) => void] {
  const tema = useSyncExternalStore(suscribir, leer, () => "claro" as Tema);
  const poner = useCallback((v: Tema) => {
    try {
      localStorage.setItem(LLAVE_TEMA, v);
    } catch {
      /* navegación privada: la elección dura lo que dure la pestaña */
    }
    aplicar(v);
    avisar();
  }, []);
  return [tema, poner];
}

/** El mismo código que corre antes del primer pintado, en <head>. Se escribe
 *  a mano y no se importa: tiene que ejecutarse antes que React, o la
 *  pantalla da un destello blanco antes de ponerse oscura. */
export const GUION_TEMA = `(function(){try{
var t=localStorage.getItem('${LLAVE_TEMA}');
var o=t==='oscuro'||(t==='sistema'&&matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.dataset.tema=o?'oscuro':'claro';
if(o){var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#0d1626');}
}catch(e){}})()`;
