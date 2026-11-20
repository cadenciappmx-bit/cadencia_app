// El código de alta que alguien ya apartó, mientras crea su cuenta y llena su
// alta. Vive en la pestaña y nada más: si cierra el navegador, lo vuelve a
// escribir. No es un secreto que valga la pena guardar más tiempo.

const LLAVE = "cadencia.codigo.alta";

export function guardarCodigo(codigo: string) {
  try {
    sessionStorage.setItem(LLAVE, codigo.trim());
  } catch {}
}

export function codigoGuardado(): string {
  try {
    return sessionStorage.getItem(LLAVE) ?? "";
  } catch {
    return "";
  }
}

export function olvidarCodigo() {
  try {
    sessionStorage.removeItem(LLAVE);
  } catch {}
}
