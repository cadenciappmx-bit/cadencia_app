"""Aplica un archivo SQL al proyecto de Supabase vía la API de administración.
Uso: python3 supabase/aplicar.py supabase/migrations/ARCHIVO.sql
El token lo inyecta el entorno; este script no lo lee ni lo guarda."""
import json, sys, urllib.request

REF = "ebrhxsqeiabfhaztbnum"
sql = open(sys.argv[1]).read()
req = urllib.request.Request(
    f"https://api.supabase.com/v1/projects/{REF}/database/query",
    data=json.dumps({"query": sql}).encode(),
    headers={"Authorization": "Bearer proxy-injected", "Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req) as r:
        print("OK", r.status, r.read().decode()[:60000])
except urllib.error.HTTPError as e:
    msg = json.loads(e.read().decode()).get("message", "")
    i = msg.find("RESULTADO ")
    print(msg[i + 10:].split("\nCONTEXT")[0] if i >= 0 else f"HTTP {e.code}: {msg[:2000]}")
