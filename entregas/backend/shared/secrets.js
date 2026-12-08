// SecretProvider: los servicios piden secretos por REFERENCIA, nunca por valor en código.
//  - FileSecretProvider: Docker secrets (/run/secrets/<ref>) o carpeta ./secrets en modo local.
//  - VaultSecretProvider: HashiCorp Vault KV v2 con autenticación AppRole (SECRET_PROVIDER=vault).
//
// Ciclo de vida (E3 / recuperación C5): los secretos NO quedan fijos al arrancar.
//  - Caché con vencimiento (SECRETS_TTL_MS, por defecto 30 s): pasado ese tiempo se vuelven a leer del administrador.
//  - SIGHUP: recarga inmediata (scripts/rotar-secreto.js la envía a los consumidores después de rotar).
//  - Un secreto rotable guarda la versión VIGENTE y, durante un período de gracia, la ANTERIOR:
//      Vault KV v2:  { value, previous, previous_until }   (la versión la numera Vault: metadata.version)
//      archivo:      texto plano (solo vigente) o JSON {"vigente","anterior","anteriorHasta","version"}
//    Quien VERIFICA una credencial acepta la vigente y, hasta 'anteriorHasta', la anterior; después la rechaza.
//    Quien LLAMA usa siempre la vigente.
//  - En los logs solo aparece la referencia, la versión y una huella (8 primeros hex de SHA-256), jamás el valor.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const log = require("./log");

const TTL_MS = Number(process.env.SECRETS_TTL_MS || 30000);
const huella = (v) => (v ? crypto.createHash("sha256").update(String(v)).digest("hex").slice(0, 8) : null);

// Interpreta el contenido guardado (texto plano o JSON de secreto rotable)
function interpretar(texto) {
  const t = String(texto).trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t);
      if (typeof j.vigente === "string") {
        return { vigente: j.vigente, anterior: j.anterior || null, anteriorHasta: j.anteriorHasta || null, version: j.version || null };
      }
    } catch { /* no es JSON de secreto rotable: se usa tal cual */ }
  }
  return { vigente: t, anterior: null, anteriorHasta: null, version: null };
}

class BaseSecretProvider {
  constructor(tipo) {
    this.tipo = tipo;
    this.cache = new Map(); // ref -> { entrada, leidoEn }
    this.vistas = new Map(); // ref -> última versión/huella registrada en el log (para avisar cambios)
  }
  // Devuelve { vigente, anterior, anteriorHasta, version } desde la caché o desde el administrador
  async entrada(ref, { forzar = false } = {}) {
    const c = this.cache.get(ref);
    if (c && !forzar && (TTL_MS <= 0 || Date.now() - c.leidoEn < TTL_MS)) return c.entrada;
    const entrada = await this.leer(ref);
    this.cache.set(ref, { entrada, leidoEn: Date.now() });
    const firma = `${entrada.version || "-"}:${huella(entrada.vigente)}`;
    const antes = this.vistas.get(ref);
    if (antes !== firma) {
      this.vistas.set(ref, firma);
      const v = entrada.version ? ` versión v${entrada.version}` : "";
      const gracia = entrada.anterior && entrada.anteriorHasta ? `; versión anterior (huella ${huella(entrada.anterior)}) aceptada hasta ${entrada.anteriorHasta}` : "";
      if (!antes) log.paso(`Secret Manager: secreto '${ref}' cargado${v} (huella ${huella(entrada.vigente)})${gracia}`, { origen: this.origen(ref) });
      else log.info(`Secret Manager: secreto '${ref}' ROTADO -> ahora${v} (huella ${huella(entrada.vigente)})${gracia}`, { origen: this.origen(ref) });
    }
    return entrada;
  }
  async obtener(ref, opciones) {
    return (await this.entrada(ref, opciones)).vigente;
  }
  // Función que entrega el valor vigente (para clientes HTTP: si el destino responde 401 se pide con forzar=true)
  porReferencia(ref) {
    const f = (forzar = false) => this.obtener(ref, { forzar });
    f.ref = ref;
    return f;
  }
  async credencial(ref, opciones) {
    return this.entrada(ref, opciones);
  }
  // Recarga todo lo que está en caché (SIGHUP o credencial desconocida)
  async recargar(motivo = "recarga") {
    const refs = [...this.cache.keys()];
    this.cache.clear();
    const fallas = [];
    for (const ref of refs) {
      try { await this.entrada(ref); } catch (e) { fallas.push(ref); }
    }
    log.info(`Secret Manager: ${motivo}: ${refs.length - fallas.length} secreto(s) releídos desde ${this.tipo}` + (fallas.length ? `; sin leer: ${fallas.join(", ")}` : ""));
  }
  rotar(ref) {
    this.cache.delete(ref);
  }
}

class FileSecretProvider extends BaseSecretProvider {
  constructor(dir) {
    super(dir === "/run/secrets" ? "Docker secrets" : "carpeta secrets");
    this.dir = dir;
  }
  origen(ref) { return path.join(this.dir, ref); }
  async leer(ref) {
    const file = path.join(this.dir, ref);
    if (!fs.existsSync(file)) throw new Error(`Secreto no disponible: ${ref}`);
    return interpretar(fs.readFileSync(file, "utf8"));
  }
}

class VaultSecretProvider extends BaseSecretProvider {
  constructor({ addr, roleIdFile, secretIdFile, mount = "secret", prefix = "fukusuke" }) {
    super("Vault");
    this.addr = addr.replace(/\/$/, "");
    this.roleIdFile = roleIdFile;
    this.secretIdFile = secretIdFile;
    this.mount = mount;
    this.prefix = prefix;
    this.token = null;
    this.tokenExp = 0;
  }
  origen(ref) { return `vault:${this.mount}/${this.prefix}/${ref}`; }
  async login() {
    const role_id = fs.readFileSync(this.roleIdFile, "utf8").trim();
    const secret_id = fs.readFileSync(this.secretIdFile, "utf8").trim();
    const r = await fetch(`${this.addr}/v1/auth/approle/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role_id, secret_id }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`Vault login falló (${r.status})`);
    const j = await r.json();
    this.token = j.auth.client_token;
    this.tokenExp = Date.now() + (j.auth.lease_duration || 3600) * 1000 * 0.8;
    log.paso(`Secret Manager: sesión AppRole iniciada en Vault (políticas: ${(j.auth.policies || []).join(", ")})`);
  }
  async leer(ref, reintento = true) {
    if (!this.token || Date.now() > this.tokenExp) await this.login();
    const r = await fetch(`${this.addr}/v1/${this.mount}/data/${this.prefix}/${ref}`, { headers: { "X-Vault-Token": this.token }, signal: AbortSignal.timeout(5000) });
    if (r.status === 403 && reintento) { this.token = null; return this.leer(ref, false); } // token vencido o revocado
    if (!r.ok) throw new Error(`Secreto no disponible en Vault: ${ref} (${r.status})`);
    const j = await r.json();
    const d = j.data.data || {};
    return {
      vigente: String(d.value).trim(),
      anterior: d.previous ? String(d.previous).trim() : null,
      anteriorHasta: d.previous_until || null,
      version: j.data.metadata ? j.data.metadata.version : null,
    };
  }
}

let unico = null;
function createSecretProvider() {
  if (unico) return unico;
  const kind = process.env.SECRET_PROVIDER || "file";
  if (kind === "vault") {
    unico = new VaultSecretProvider({
      addr: process.env.VAULT_ADDR || "http://vault:8200",
      roleIdFile: process.env.VAULT_ROLE_ID_FILE || "/run/secrets/vault-role-id",
      secretIdFile: process.env.VAULT_SECRET_ID_FILE || "/run/secrets/vault-secret-id",
    });
  } else {
    // Docker monta los secretos en /run/secrets; en modo local se usa la carpeta ./secrets del proyecto
    const dir = process.env.SECRETS_DIR || (fs.existsSync("/run/secrets") ? "/run/secrets" : path.join(__dirname, "..", "secrets"));
    unico = new FileSecretProvider(dir);
  }
  // SIGHUP = "se rotó un secreto": releer desde el administrador sin reiniciar el proceso (Windows no tiene SIGHUP)
  if (process.platform !== "win32") {
    process.on("SIGHUP", () => { unico.recargar("SIGHUP recibido (rotación)").catch(() => {}); });
  }
  return unico;
}
const proveedorActual = () => unico;

module.exports = { FileSecretProvider, VaultSecretProvider, createSecretProvider, proveedorActual, interpretar, huella };
