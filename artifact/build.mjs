// Empaqueta la app en un solo HTML para publicarla como página (sin servidor).
import { build } from "esbuild";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = process.argv[2] ?? path.join(root, "artifact", "dist", "cadencia.html");

const result = await build({
  entryPoints: [path.join(root, "artifact/entry.tsx")],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  jsx: "automatic",
  target: "es2020",
  tsconfig: path.join(root, "tsconfig.json"),
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_CADENCIA_STANDALONE": '"1"' },
  alias: {
    "next/link": path.join(root, "artifact/shims/link.tsx"),
    "next/navigation": path.join(root, "artifact/shims/navigation.ts"),
  },
  logLevel: "warning",
  charset: "ascii",
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const cssDir = path.join(root, ".next/static/chunks");
const css = readdirSync(cssDir)
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(path.join(cssDir, f), "utf8"))
  .join("\n")
  .replace(/@font-face\{[^}]*\}/g, "");

const html = `<meta charset="utf-8">
<title>cadencia</title>
<meta name="theme-color" content="#16233A">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap">
<style>
:root{--font-inter:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light}
html,body{height:100%}
body{margin:0;background:#F7F5F0;color:#16233A}
#root{min-height:100%;display:flex;flex-direction:column}
</style>
<style>${css}</style>
<div id="root"></div>
<script>${js}</script>
`;
writeFileSync(out, html);
console.log(`${out} · ${(html.length / 1024).toFixed(0)} KB`);

// Copia completa de la app para los teléfonos de la demo (se publica junto a la página).
const app = `<!doctype html>
<html lang="es-MX">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
${html.replace("<title>cadencia</title>", "<title>cadencia · teléfono</title>")}
`.replace("<div id=\"root\"></div>", "</head><body><div id=\"root\"></div>");
const appOut = path.join(path.dirname(out), "app.html");
writeFileSync(appOut, app);
console.log(`${appOut} · ${(app.length / 1024).toFixed(0)} KB`);
