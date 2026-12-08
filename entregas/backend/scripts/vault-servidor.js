// Administrador de secretos del despliegue E3: HashiCorp Vault en MODO SERVIDOR (no "dev"): almacenamiento
// persistente en un volumen, sellado/desellado, bitácora de auditoría de Vault y un AppRole por servicio.
//
//   node scripts/vault-servidor.js iniciar   → inicializa (1.ª vez), deshace el sellado, activa KV v2, AppRole y la
//                                             auditoría; carga los secretos que falten y escribe una política por
//                                             servicio (solo lectura de SUS referencias, shared/mapa-secretos.js)
//   node scripts/vault-servidor.js estado    → sellado, versiones de cada secreto (sin valores) y políticas
//
// Archivos que deja en secrets/vault/ (carpeta ignorada por git, nunca entra a una imagen):
//   operador.json            llave de desellado + token raíz (solo para iniciar / desellar)
//   operador-token           token del rol "fk-operador" (rotar secretos, leer versiones): NO puede leer AppRoles
//   <servicio>-role-id / -secret-id   credenciales AppRole que cada contenedor recibe como Docker secret (solo las suyas)
require("../shared/env");
const fs = require("fs");
const path = require("path");
const { SERVICIOS, SOLO_ARRANQUE } = require("../shared/mapa-secretos");
const { interpretar, huella } = require("../shared/secrets");

const ADDR = (process.env.VAULT_ADDR_OPERADOR || "http://127.0.0.1:8200").replace(/\/$/, "");
const DIR = path.resolve(process.env.SECRETS_DIR || path.join(__dirname, "..", "secrets"));
const DIRV = path.join(DIR, "vault");
const PREFIJO = "fukusuke";

async function api(metodo, ruta, { token, body, ok404 = false } = {}) {
  const r = await fetch(`${ADDR}/v1/${ruta}`, {
    method: metodo,
    headers: { ...(token ? { "X-Vault-Token": token } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  if (ok404 && r.status === 404) return null;
  const texto = await r.text();
  let j = null;
  try { j = texto ? JSON.parse(texto) : null; } catch { j = null; }
  if (!r.ok) throw new Error(`Vault ${metodo} /v1/${ruta} -> ${r.status} ${j && j.errors ? j.errors.join("; ") : ""}`);
  return j;
}

async function esperarVault(segundos = 60) {
  const fin = Date.now() + segundos * 1000;
  while (Date.now() < fin) {
    try { return await api("GET", "sys/seal-status"); } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  throw new Error(`Vault no responde en ${ADDR} (¿está arriba el contenedor fk-vault?)`);
}

const leerJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const escribir = (f, v) => fs.writeFileSync(f, v.endsWith("\n") ? v : v + "\n", { mode: 0o600 });

function politicaServicio(servicio) {
  return SERVICIOS[servicio].filter((ref) => !SOLO_ARRANQUE(ref))
    .map((ref) => `path "secret/data/${PREFIJO}/${ref}" {\n  capabilities = ["read"]\n}`).join("\n");
}
// El operador rota y consulta versiones de los secretos de la aplicación; no administra AppRoles ni políticas
const POLITICA_OPERADOR = `
path "secret/data/${PREFIJO}/*" { capabilities = ["create", "update", "read"] }
path "secret/metadata/${PREFIJO}/*" { capabilities = ["read", "list"] }
path "sys/policies/acl/fk-*" { capabilities = ["read"] }
`;

async function iniciar() {
  fs.mkdirSync(DIRV, { recursive: true, mode: 0o700 });
  let estado = await esperarVault();
  const fOperador = path.join(DIRV, "operador.json");
  if (!estado.initialized) {
    const init = await api("PUT", "sys/init", { body: { secret_shares: 1, secret_threshold: 1 } });
    escribir(fOperador, JSON.stringify({ unseal_key: init.keys_base64[0], root_token: init.root_token, creado: new Date().toISOString() }, null, 2));
    console.log("Vault inicializado (1 llave de desellado). Llave y token raíz guardados en secrets/vault/operador.json");
    estado = await api("GET", "sys/seal-status");
  }
  if (!fs.existsSync(fOperador)) throw new Error("Vault ya estaba inicializado pero falta secrets/vault/operador.json (¿se borró la carpeta secrets?). Usa e3-detener.bat borrar y vuelve a desplegar.");
  const op = leerJson(fOperador);
  if (estado.sealed) {
    await api("PUT", "sys/unseal", { body: { key: op.unseal_key } });
    console.log("Vault: sellado deshecho con la llave de desellado");
  }
  const root = op.root_token;

  // Motor KV v2 en secret/, AppRole y bitácora de auditoría de Vault (cada lectura queda registrada con valores en HMAC)
  const montajes = await api("GET", "sys/mounts", { token: root });
  if (!montajes["secret/"] && !(montajes.data && montajes.data["secret/"])) {
    await api("POST", "sys/mounts/secret", { token: root, body: { type: "kv", options: { version: "2" } } });
    console.log("Vault: motor KV v2 activado en secret/");
  }
  const auths = await api("GET", "sys/auth", { token: root });
  if (!auths["approle/"] && !(auths.data && auths.data["approle/"])) {
    await api("POST", "sys/auth/approle", { token: root, body: { type: "approle" } });
    console.log("Vault: autenticación AppRole activada");
  }
  const auditorias = await api("GET", "sys/audit", { token: root });
  if (!auditorias["file/"] && !(auditorias.data && auditorias.data["file/"])) {
    await api("PUT", "sys/audit/file", { token: root, body: { type: "file", options: { file_path: "/vault/logs/audit.log" } } });
    console.log("Vault: bitácora de auditoría activada en /vault/logs/audit.log (valores en HMAC, nunca en claro)");
  }

  // Secretos de la aplicación: se cargan SOLO si no existen (una rotación posterior no se pisa al volver a desplegar)
  let cargados = 0;
  let existentes = 0;
  for (const ref of fs.readdirSync(DIR).filter((f) => fs.statSync(path.join(DIR, f)).isFile()).sort()) {
    if (SOLO_ARRANQUE(ref)) continue;
    const actual = await api("GET", `secret/data/${PREFIJO}/${ref}`, { token: root, ok404: true });
    if (actual) { existentes += 1; continue; }
    const e = interpretar(fs.readFileSync(path.join(DIR, ref), "utf8"));
    await api("POST", `secret/data/${PREFIJO}/${ref}`, { token: root, body: { data: { value: e.vigente } } });
    cargados += 1;
  }
  console.log(`Vault: ${cargados} secreto(s) cargados en secret/${PREFIJO}/ y ${existentes} ya existían (se conservan sus versiones)`);

  // Una política y un AppRole por servicio
  for (const s of Object.keys(SERVICIOS)) {
    await api("PUT", `sys/policies/acl/fk-${s}`, { token: root, body: { policy: politicaServicio(s) } });
    await api("POST", `auth/approle/role/${s}`, { token: root, body: { token_policies: [`fk-${s}`], token_ttl: "1h", token_max_ttl: "4h", secret_id_ttl: "720h" } });
    const roleId = (await api("GET", `auth/approle/role/${s}/role-id`, { token: root })).data.role_id;
    const secretId = (await api("POST", `auth/approle/role/${s}/secret-id`, { token: root, body: {} })).data.secret_id;
    escribir(path.join(DIRV, `${s}-role-id`), roleId);
    escribir(path.join(DIRV, `${s}-secret-id`), secretId);
  }
  console.log(`Vault: ${Object.keys(SERVICIOS).length} AppRoles (${Object.keys(SERVICIOS).join(", ")}), cada uno con política fk-<servicio> de solo lectura de sus referencias`);

  // Token del operador (rotaciones): política acotada, vence en 32 días
  await api("PUT", "sys/policies/acl/fk-operador", { token: root, body: { policy: POLITICA_OPERADOR } });
  const fTok = path.join(DIRV, "operador-token");
  let valido = false;
  if (fs.existsSync(fTok)) {
    try { await api("GET", "auth/token/lookup-self", { token: fs.readFileSync(fTok, "utf8").trim() }); valido = true; } catch { valido = false; }
  }
  if (!valido) {
    const t = await api("POST", "auth/token/create", { token: root, body: { policies: ["fk-operador"], ttl: "768h", display_name: "operador-fukusuke", no_parent: true } });
    escribir(fTok, t.auth.client_token);
    console.log("Vault: token del operador (política fk-operador) guardado en secrets/vault/operador-token");
  }
  console.log("Vault listo: modo servidor, almacenamiento persistente (volumen vault-data), auditoría activa.");
}

async function estado() {
  const s = await esperarVault(10);
  console.log(`Vault ${ADDR}: inicializado=${s.initialized} sellado=${s.sealed} versión=${s.version} almacenamiento=${s.storage_type || "-"}`);
  if (s.sealed) return;
  const token = fs.readFileSync(path.join(DIRV, "operador-token"), "utf8").trim();
  const lista = await api("GET", `secret/metadata/${PREFIJO}?list=true`, { token, ok404: true });
  for (const ref of (lista && lista.data.keys) || []) {
    const m = await api("GET", `secret/metadata/${PREFIJO}/${ref}`, { token });
    const d = await api("GET", `secret/data/${PREFIJO}/${ref}`, { token });
    const gracia = d.data.data.previous_until ? ` · anterior (huella ${huella(d.data.data.previous)}) aceptada hasta ${d.data.data.previous_until}` : "";
    console.log(`  ${ref.padEnd(26)} v${m.data.current_version}  huella ${huella(d.data.data.value)}  actualizado ${m.data.updated_time.slice(0, 19)}${gracia}`);
  }
}

const accion = process.argv[2] || "iniciar";
({ iniciar, estado }[accion] || (() => { throw new Error("Uso: node scripts/vault-servidor.js iniciar|estado"); }))()
  .catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
