"""Sube los textos de los correos de la cuenta a Supabase Auth.

Uso: python3 supabase/correos.py          (los pone)
     python3 supabase/correos.py --ver    (enseña lo que pondría, sin tocar nada)

Los correos viven en supabase/correos/*.html. Esto solo cambia *qué dicen*;
de dónde salen se configura en el panel (ver CORREOS.md).

Ojo con el orden: Supabase no deja cambiar los textos mientras el proyecto
use su servicio de correo de fábrica. Primero el SMTP propio, después esto.
Si se corre antes, contesta `entitlement_required` y no cambia nada.

El token lo inyecta el entorno; este script no lo lee ni lo guarda.
"""
import json, pathlib, sys, urllib.error, urllib.request

REF = "ebrhxsqeiabfhaztbnum"
AQUI = pathlib.Path(__file__).parent / "correos"


def leer(nombre: str) -> str:
    return (AQUI / nombre).read_text()


CAMBIOS = {
    "mailer_subjects_confirmation": "Confirma tu correo para entrar a cadencia",
    "mailer_templates_confirmation_content": leer("confirmar.html"),
    "mailer_subjects_recovery": "Cambia tu contraseña de cadencia",
    "mailer_templates_recovery_content": leer("contrasena.html"),
    "mailer_subjects_email_change": "Confirma tu correo nuevo en cadencia",
    "mailer_templates_email_change_content": leer("correo-nuevo.html"),
    # Estos dos avisan de algo que ya pasó; Supabase los manda solos si se
    # encienden. Al menos que el asunto esté en español.
    "mailer_subjects_password_changed_notification": "Tu contraseña de cadencia cambió",
    "mailer_subjects_email_changed_notification": "El correo de tu cuenta de cadencia cambió",
}

if "--ver" in sys.argv:
    for k, v in CAMBIOS.items():
        print(f"--- {k} ---")
        print(v if len(v) < 400 else v[:400] + "\n…")
    sys.exit(0)

req = urllib.request.Request(
    f"https://api.supabase.com/v1/projects/{REF}/config/auth",
    data=json.dumps(CAMBIOS).encode(),
    headers={"Authorization": "Bearer proxy-injected", "Content-Type": "application/json"},
    method="PATCH",
)
try:
    with urllib.request.urlopen(req) as r:
        d = json.load(r)
    print("OK", r.status)
    for k in CAMBIOS:
        puesto = str(d.get(k, ""))
        print(f"  {k}: {'puesto' if puesto.strip() == CAMBIOS[k].strip() else 'NO COINCIDE'}")
except urllib.error.HTTPError as e:
    cuerpo = e.read().decode()
    if "entitlement_required" in cuerpo:
        print("Todavía no: Supabase no deja cambiar los textos mientras el proyecto")
        print("use su correo de fábrica. Configura primero el SMTP propio (CORREOS.md)")
        print("y vuelve a correr esto.")
    else:
        print("HTTP", e.code, cuerpo[:600])
    sys.exit(1)
