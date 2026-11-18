// Los datos de contacto que se muestran en soporte y en el aviso de privacidad.
// Google pide una dirección, un correo y un teléfono de soporte para aprobar
// la cuenta de emisor de Wallet.
export const CONTACTO = {
  correo: "soporte@appcadencia.com",
  // Diez dígitos, sin +52. Vacío = no se muestra el bloque de WhatsApp.
  whatsapp: "",
  ciudad: "Hermosillo, Sonora, México",
};

export const waLink = (texto: string) =>
  CONTACTO.whatsapp ? `https://wa.me/52${CONTACTO.whatsapp}?text=${encodeURIComponent(texto)}` : null;
