// Registro de una ejecución (RUNxx) y de sus evidencias numeradas (RUNxx-E001...).
// Cada evidencia queda en evidencias/<RUN>/<PR>/<E-id>-<nombre> y en el índice evidencias/<RUN>/indice.csv con su
// prueba, tipo, descripción y el identificador que la vincula (correlationId, pedido, folio...).
// Todo lo que se guarda pasa por depurar(): cookies, cabeceras de credenciales, contraseñas y tokens quedan enmascarados.
const fs = require("fs");
const path = require("path");

const CLAVES_SENSIBLES = /^(cookie|set-cookie|authorization|x-csrf-token|x-user-token|x-vault-token|password|clave|token|secret|secret_id|role_id|refresh|fk_at|fk_rt|fk_csrf)$/i;

function depurar(valor, profundidad = 0) {
  if (profundidad > 8 || valor === null || valor === undefined) return valor;
  if (Array.isArray(valor)) return valor.map((v) => depurar(v, profundidad + 1));
  if (typeof valor === "object") {
    const out = {};
    for (const [k, v] of Object.entries(valor)) out[k] = CLAVES_SENSIBLES.test(k) ? "[enmascarado]" : depurar(v, profundidad + 1);
    return out;
  }
  if (typeof valor === "string") {
    return valor
      .replace(/(fk_(?:at|rt|csrf)=)[^;\s"]+/g, "$1[enmascarado]")
      .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/g, "$1[enmascarado]")
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[JWT enmascarado]");
  }
  return valor;
}

const ESTADOS = { aprobada: "Aprobada", fallida: "Fallida", bloqueada: "Bloqueada", no_ejecutada: "No ejecutada" };

class Ejecucion {
  constructor({ run, raiz, contexto }) {
    this.run = run;
    this.dir = path.join(raiz, run);
    fs.mkdirSync(this.dir, { recursive: true });
    this.contexto = contexto;
    this.n = 0;
    this.indice = [];
    this.pruebas = [];
    this.inicio = new Date();
  }
  nuevaId() { this.n += 1; return `${this.run}-E${String(this.n).padStart(3, "0")}`; }
  prueba(meta) { const p = new Prueba(this, meta); this.pruebas.push(p); return p; }
  guardar() {
    const fin = new Date();
    const resumen = { aprobada: 0, fallida: 0, bloqueada: 0, no_ejecutada: 0 };
    this.pruebas.forEach((p) => { resumen[p.estado] = (resumen[p.estado] || 0) + 1; });
    const datos = { run: this.run, contexto: this.contexto, inicio: this.inicio.toISOString(), fin: fin.toISOString(), resumen,
      pruebas: this.pruebas.map((p) => p.json()) };
    fs.writeFileSync(path.join(this.dir, "resultados.json"), JSON.stringify(datos, null, 2));
    const csv = ["evidencia;prueba;tipo;archivo;descripcion;vinculo"]
      .concat(this.indice.map((e) => [e.id, e.prueba, e.tipo, e.archivo, e.descripcion, e.vinculo || ""].map((x) => String(x).replace(/;/g, ",").replace(/\r?\n/g, " ")).join(";")));
    fs.writeFileSync(path.join(this.dir, "indice.csv"), "﻿" + csv.join("\r\n") + "\r\n");
    fs.writeFileSync(path.join(this.dir, "registro.md"), this.markdown(datos));
    return datos;
  }
  markdown(d) {
    const c = d.contexto;
    const l = [`# Registro de ejecución ${this.run}`, "",
      "| Campo | Valor |", "|---|---|",
      `| Ejecución | ${this.run} |`, `| Versión (commit) | ${c.version} |`, `| Protocolo | ${c.protocolo} |`,
      `| Inicio | ${c.inicioLocal} (${c.zona}) |`, `| Fin | ${new Date(d.fin).toLocaleString("es-CL", { timeZone: c.zona })} |`,
      `| Ejecutor | ${c.ejecutor} |`, `| Entorno | ${c.entorno} |`, `| Navegador | ${c.navegador} |`, `| Viewports | ${c.viewports} |`,
      `| Datos | ${c.datos} |`, `| Dependencias | ${c.dependencias} |`, "",
      `Resultado: **${d.resumen.aprobada} aprobadas, ${d.resumen.fallida} fallidas, ${d.resumen.bloqueada} bloqueadas, ${d.resumen.no_ejecutada} no ejecutadas** de ${d.pruebas.length}.`, ""];
    for (const p of d.pruebas) {
      l.push(`## ${p.id} — ${p.titulo}`, "", `- Criterio ${p.ca}: ${p.criterio}`, `- Estado: **${ESTADOS[p.estado]}**${p.motivo ? ` — ${p.motivo}` : ""}`,
        `- Esperado: ${p.esperado}`, `- Observado: ${p.observado || "—"}`, `- Vinculación: ${p.vinculos.join(", ") || "—"}`, "", "| Paso | Resultado | Detalle |", "|---|---|---|");
      p.pasos.forEach((s) => l.push(`| ${s.texto.replace(/\|/g, "/")} | ${s.ok === null ? "—" : s.ok ? "OK" : "NO"} | ${String(s.detalle || "").replace(/\|/g, "/").replace(/\n/g, " ")} |`));
      l.push("", "Evidencias:", ...p.evidencias.map((e) => `- ${e.id} (${e.tipo}): \`${e.archivo}\` — ${e.descripcion}${e.vinculo ? ` [${e.vinculo}]` : ""}`), "");
    }
    return l.join("\n");
  }
}

class Prueba {
  constructor(ej, meta) {
    this.ej = ej;
    Object.assign(this, { id: meta.id, ca: meta.ca, titulo: meta.titulo, criterio: meta.criterio, flujo: meta.flujo, req: meta.req });
    this.dir = path.join(ej.dir, meta.id);
    this.pasos = [];
    this.evidencias = [];
    this.vinculos = [];
    this.estado = "no_ejecutada";
    this.motivo = null;
    this.esperado = meta.criterio;
    this.observado = null;
    this.inicio = new Date();
  }
  // ok: true/false cuenta para el criterio; null o undefined = paso informativo (no decide el resultado)
  paso(texto, ok, detalle) { this.pasos.push({ texto, ok: ok === undefined || ok === null ? null : !!ok, detalle, hora: new Date().toISOString() }); return ok; }
  vincular(...v) { v.filter(Boolean).forEach((x) => { if (!this.vinculos.includes(x)) this.vinculos.push(x); }); }
  // contenido: objeto (JSON depurado), texto o Buffer (PNG/PDF/XLSX)
  evidencia(tipo, nombre, contenido, descripcion, vinculo) {
    fs.mkdirSync(this.dir, { recursive: true });
    const id = this.ej.nuevaId();
    const archivo = `${id}-${nombre}`;
    const ruta = path.join(this.dir, archivo);
    if (Buffer.isBuffer(contenido)) fs.writeFileSync(ruta, contenido);
    else if (typeof contenido === "string") fs.writeFileSync(ruta, depurar(contenido));
    else fs.writeFileSync(ruta, JSON.stringify(depurar(contenido), null, 2));
    const rel = path.relative(path.dirname(this.ej.dir), ruta).split(path.sep).join("/");
    const e = { id, prueba: this.id, tipo, archivo: rel, descripcion, vinculo: vinculo || null };
    this.evidencias.push(e);
    this.ej.indice.push(e);
    return id;
  }
  terminar(estado, observado, motivo) {
    this.estado = estado;
    this.observado = observado;
    this.motivo = motivo || null;
    this.fin = new Date();
  }
  json() {
    return { id: this.id, ca: this.ca, flujo: this.flujo, req: this.req, titulo: this.titulo, criterio: this.criterio, estado: this.estado,
      motivo: this.motivo, esperado: this.esperado, observado: this.observado, vinculos: this.vinculos, pasos: this.pasos, evidencias: this.evidencias,
      inicio: this.inicio.toISOString(), fin: (this.fin || new Date()).toISOString() };
  }
}

module.exports = { Ejecucion, depurar, ESTADOS };
