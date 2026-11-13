"""Prueba de interfaz T12: recorrido completo en el frontend real contra el backend (Playwright).
Genera capturas en tests/resultados/capturas/. Uso: python3 tests/ui/flujo_ui.py
"""
import json
import os
import re
import sys
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "https://localhost:8443")
MAIL = os.environ.get("MAIL_URL", "http://localhost:8025")
RAIZ = os.path.join(os.path.dirname(__file__), "..", "..")
OUT = os.path.join(RAIZ, "tests", "resultados", "capturas")
os.makedirs(OUT, exist_ok=True)
secreto = lambda ref: open(os.path.join(RAIZ, "secrets", ref)).read().strip()


def run_valido(n):
    cuerpo = str(n)
    suma, mult = 0, 2
    for d in reversed(cuerpo):
        suma += int(d) * mult
        mult = 2 if mult == 7 else mult + 1
    r = 11 - (suma % 11)
    dv = "0" if r == 11 else "K" if r == 10 else str(r)
    return f"{cuerpo[:-6]}.{cuerpo[-6:-3]}.{cuerpo[-3:]}-{dv}"


resultado = {"pasos": [], "errores_consola": [], "red_boleta": []}


def paso(nombre, ok=True, detalle=""):
    resultado["pasos"].append({"paso": nombre, "ok": ok, "detalle": detalle})
    print(("OK " if ok else "XX ") + nombre + (f" — {detalle}" if detalle else ""))


def esperar(condicion, ms=10000):
    """Espera a que se cumpla una condición revisándola desde Python (la CSP de la página no permite el eval que
    usa wait_for_function con texto)."""
    fin = time.time() + ms / 1000
    while time.time() < fin:
        if condicion():
            return
        time.sleep(0.1)
    raise TimeoutError("La condición no se cumplió a tiempo")


def captura(page, nombre, full=False):
    page.screenshot(path=os.path.join(OUT, nombre), full_page=full)


def nuevo_contexto(browser, movil=False):
    if movil:
        ctx = browser.new_context(ignore_https_errors=True, viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    else:
        ctx = browser.new_context(ignore_https_errors=True, viewport={"width": 1280, "height": 860})
    page = ctx.new_page()
    page.on("dialog", lambda d: d.accept("Me equivoqué de bebida") if d.type == "prompt" else d.accept())
    page.on("console", lambda m: resultado["errores_consola"].append(m.text) if m.type == "error" else None)
    return ctx, page


def login(page, email, password):
    page.goto(f"{BASE}/registro.php")
    page.fill("#login-email", email)
    page.fill("#login-password", password)
    page.click("#tab-login button.btn-principal")
    page.wait_for_load_state("networkidle")


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx, page = nuevo_contexto(browser)

    # 1-2. Inicio y carta servidos por el gateway, carta desde S01
    page.goto(f"{BASE}/index.php")
    page.wait_for_selector("#destacados .tarjeta-producto")
    captura(page, "01_inicio.png")
    page.goto(f"{BASE}/menu.php")
    page.wait_for_selector("#lista-productos .tarjeta-producto")
    n = page.locator("#lista-productos .tarjeta-producto").count()
    captura(page, "02_carta.png")
    paso("Carta cargada desde S01", n >= 10, f"{n} productos")

    # 3-5. Registro, correo de verificación (sandbox) y activación
    email = f"ui.{int(time.time())}@example.com"
    usuario = f"ui{int(time.time())}"
    page.goto(f"{BASE}/registro.php")
    page.click("button[data-bs-target='#tab-registro']")
    page.fill("#reg-run", run_valido(40000000 + int(time.time()) % 9000000))
    page.fill("#reg-nombre", "Valentina Soto")
    page.fill("#reg-direccion", "Av. Pajaritos 2450")
    # comuna: <select> armado con GET /api/v1/comunas (S39); provincia y región se completan solas
    esperar(lambda: page.get_attribute("#reg-provincia", "readonly") is not None)
    comunas_ui = page.locator("#reg-comuna option").all_inner_texts()
    page.select_option("#reg-comuna", "Maipú")
    paso("Comunas con despacho en el registro (S39, select desde la API)",
         "Maipú" in comunas_ui and page.input_value("#reg-provincia") == "Santiago" and page.input_value("#reg-region") == "Metropolitana",
         f"opciones: {', '.join(comunas_ui)}; provincia {page.input_value('#reg-provincia')}, región {page.input_value('#reg-region')}")
    page.fill("#reg-nacimiento", "1998-07-15")
    page.select_option("#reg-sexo", "F")
    page.fill("#correo-registro", email)
    page.fill("#reg-usuario", usuario)
    page.fill("#reg-telefono", "+56 9 8765 4321")
    page.fill("#reg-password", "ClaveSegura2026")
    page.click("#tab-registro button.btn-principal")
    page.wait_for_selector("#mensaje-validacion:has-text('Te enviamos un correo')")
    page.locator("#mensaje-validacion").scroll_into_view_if_needed()
    captura(page, "03_registro.png")
    aviso_reg = page.inner_text("#mensaje-validacion")
    paso("Registro S03 desde registro.php (con nombre de usuario; avisa si el correo quedó en la bandeja de prueba)",
         "bandeja de prueba" in aviso_reg, f"{email} · @{usuario} · {aviso_reg.splitlines()[-1][:80]}")

    time.sleep(0.8)
    page.goto(MAIL + "/")
    page.locator("details summary").first.click()  # versión HTML (la que se envía por Resend) con el botón Activar
    page.wait_for_timeout(500)
    captura(page, "04_correo_sandbox.png", full=True)
    enlace = page.locator(f"div:has-text('{email}') a").first.get_attribute("href")
    page.goto(enlace)
    page.wait_for_selector("#panel-verificacion:has-text('Correo confirmado')")
    captura(page, "05_correo_confirmado.png")
    paso("Verificación de correo S04 (RF11)", True)

    # 6. Login con el NOMBRE DE USUARIO y armado del carrito
    login(page, usuario, "ClaveSegura2026")
    paso("Login S05 (cookie HttpOnly)", "menu.php" in page.url, page.url)
    page.wait_for_selector("#lista-productos .tarjeta-producto")
    page.click(".tarjeta-producto:has-text('California Roll') .btn-agregar")
    page.click(".tarjeta-producto:has-text('California Roll') .btn-agregar")
    page.click(".tarjeta-producto:has-text('Bebida Lata') .btn-agregar")
    page.goto(f"{BASE}/carrito.php")
    page.wait_for_selector("#lista-carrito .item-carrito")
    page.wait_for_selector("#direccion-entrega")
    captura(page, "06_carrito_borrador.png")

    # 7-8. Pedido creado en el servidor (S06) y anulación con motivo (S08)
    page.click("#btn-continuar")
    page.wait_for_selector("#lista-carrito:has-text('Pedido N°')")
    captura(page, "07_pedido_servidor.png")
    total_servidor = page.inner_text("#total-carrito")
    page.click(".item-carrito:has-text('Bebida Lata') .btn-anular")
    page.wait_for_selector(".item-anulado:has-text('Anulado: Me equivoqué de bebida')")
    captura(page, "08_anulacion_motivo.png")
    paso("Pedido S06 y anulación con motivo S08 (RF3)", True, f"total servidor {total_servidor}")

    # 9-11. Pago Servipag (sandbox) y boleta
    page.click("#btn-continuar")
    page.wait_for_url(re.compile(r".*/pago\.php"))
    esperar(lambda: page.text_content("#total-pago") != "$0")
    page.click(".opcion-pago:has-text('Servipag')")
    captura(page, "09_pago.png")
    page.click("button:has-text('Confirmar pago')")
    page.wait_for_url(re.compile(r".*localhost:8090/pagar/.*"))
    captura(page, "10_servipag_sandbox.png")
    red = []
    page.on("response", lambda r: red.append({"metodo": r.request.method, "url": r.url.replace(BASE, ""), "status": r.status})
            if "/api/v1/" in r.url else None)
    page.click("button:has-text('Pagar')")
    page.wait_for_url(re.compile(r".*/boleta\.php.*"))
    page.wait_for_selector("#sello-boleta:has-text('Pago confirmado')", timeout=20000)
    page.wait_for_selector("#emision-boleta:has-text('Cajero Virtual')")
    captura(page, "11_boleta.png", full=True)
    # boleta en PDF desde la misma página (S32 vía R34)
    page.wait_for_selector("#btn-boleta-pdf:not(.d-none)")
    with page.expect_download() as descarga:
        page.click("#btn-boleta-pdf")
    archivo_boleta = descarga.value.suggested_filename
    resultado["boleta_pdf"] = archivo_boleta
    paso("Boleta descargada en PDF (S32)", archivo_boleta.startswith("boleta-B-") and archivo_boleta.endswith(".pdf"), archivo_boleta)
    folio = page.inner_text("#folio-boleta")
    url_boleta = page.url
    resultado["red_boleta"] = red
    paso("Pago Servipag sandbox → boleta (G01 + S13)", True, folio)

    # 13. Panel de despacho (G02 + S18)
    ctx2, p2 = nuevo_contexto(browser)
    login(p2, "despacho", secreto("seed-despacho-password"))
    p2.wait_for_selector(".tarjeta-despacho")
    captura(p2, "13_despacho.png")
    paso("Panel de despacho P10 (G02)", "despacho.php" in p2.url, f"{p2.locator('.tarjeta-despacho').count()} pedidos en cola")

    # 14-16. Panel de administración
    ctx3, p3 = nuevo_contexto(browser)
    login(p3, "admin", secreto("seed-admin-password"))
    # 25. Pedidos en curso (S37): es la primera pestaña del panel
    p3.wait_for_selector("#tab-pedidos.show.active #tabla-pedidos tbody tr td")
    p3.wait_for_timeout(400)
    captura(p3, "25_admin_pedidos_en_curso.png")
    filas_ped = p3.locator("#tabla-pedidos tbody tr").count()
    con_cliente = p3.locator("#tabla-pedidos thead th:has-text('Cliente')").count() == 1
    paso("Pedidos en curso con nombre del cliente en P11 (S37)", filas_ped > 0 and con_cliente, f"{filas_ped} pedidos; columna Cliente: {con_cliente}")
    p3.click("button[data-bs-target='#tab-productos']")
    p3.wait_for_selector("#tab-productos.show.active #tabla-productos tr")
    p3.wait_for_timeout(300)
    captura(p3, "14_admin_productos.png")
    p3.click("button[data-bs-target='#tab-depositos']")
    p3.wait_for_selector("#tab-depositos.show.active")
    p3.wait_for_timeout(700)
    captura(p3, "15_admin_depositos.png")
    p3.click("button[data-bs-target='#tab-reporte']")
    p3.wait_for_selector("#tab-reporte.show.active #reporte .barra-reporte")
    p3.wait_for_timeout(700)
    captura(p3, "16_admin_reporte.png")
    paso("Panel de administración P11 (S01 todos, S21, S19)", True)
    descargas = []
    for formato in ("pdf", "xlsx"):
        with p3.expect_download() as d:
            p3.click(f"#btn-rep-{formato}")
        descargas.append(d.value.suggested_filename)
    resultado["reporte_descargas"] = descargas
    paso("Reporte descargado en PDF y Excel (S30)", descargas[0].endswith(".pdf") and descargas[1].endswith(".xlsx"), ", ".join(descargas))
    # 19-20. Mantenedores de clientes (CU3) y usuarios (CU2)
    p3.click("button[data-bs-target='#tab-clientes']")
    p3.wait_for_selector("#tab-clientes.show.active #tabla-clientes tr")
    p3.fill("#bc-q", email)
    p3.click("#tab-clientes form button")
    p3.wait_for_selector(f"#tabla-clientes td:has-text('{email}')")
    p3.click("#tabla-clientes button:has-text('Editar')")
    p3.wait_for_selector("#editar-cliente:not(.d-none)")
    p3.wait_for_timeout(300)
    captura(p3, "19_admin_clientes.png")
    p3.click("button[data-bs-target='#tab-usuarios']")
    p3.wait_for_selector("#tab-usuarios.show.active #tabla-usuarios tr")
    p3.wait_for_timeout(300)
    captura(p3, "20_admin_usuarios.png")
    paso("Mantenedores de clientes (CU3: S22–S24) y usuarios (CU2: S27) en P11", True)
    # 22. Bitácora de auditoría (S31, MongoDB fk_auditoria)
    p3.click("button[data-bs-target='#tab-bitacora']")
    p3.wait_for_selector("#tab-bitacora.show.active #bitacora tbody tr td")
    p3.wait_for_timeout(400)
    captura(p3, "22_admin_bitacora.png")
    paso("Bitácora de auditoría en P11 (S31)", p3.locator("#bitacora tbody tr").count() > 0, f"{p3.locator('#bitacora tbody tr').count()} filas")
    # 23. Roles y permisos guardados en la BD (S36)
    p3.click("button[data-bs-target='#tab-roles']")
    p3.wait_for_selector("#tab-roles.show.active #tabla-roles table tbody tr")
    p3.wait_for_timeout(300)
    filas_roles = p3.locator("#matriz-roles tbody tr").count() - 1  # la última fila tiene los botones Guardar
    paso("Roles y permisos desde la BD en P11 (S36)", filas_roles == 18, f"{filas_roles} permisos × 4 roles")
    # 26. El ADMIN da un privilegio al jefe desde la matriz (S38) y lo vuelve a quitar
    casilla = "#matriz-roles input[data-rol='DUENO'][data-permiso='clientes.ver']"
    p3.check(casilla)
    p3.click("#matriz-roles button[onclick=\"guardarRol('DUENO')\"]")
    p3.wait_for_selector("#aviso-admin:not(.d-none):has-text('se dio clientes.ver')")
    p3.wait_for_selector(casilla + ":checked")
    p3.wait_for_timeout(300)
    captura(p3, "23_admin_roles.png", full=True)
    aviso_dar = p3.inner_text("#aviso-admin")
    p3.uncheck(casilla)
    p3.click("#matriz-roles button[onclick=\"guardarRol('DUENO')\"]")
    p3.wait_for_selector("#aviso-admin:has-text('se quitó clientes.ver')")
    paso("Privilegios editables: el ADMIN da y quita clientes.ver al jefe (S38)", "se dio clientes.ver" in aviso_dar, aviso_dar[:90])
    # 24. Mi cuenta del cliente: usuario, rol y permisos (S34)
    page.goto(f"{BASE}/cuenta.php")
    page.wait_for_selector("#lista-permisos li")
    page.wait_for_timeout(300)
    captura(page, "24_mi_cuenta.png", full=True)
    paso("Mi cuenta (S34): usuario, rol y permisos del cliente", page.locator("#lista-permisos li").count() == 7, f"{page.locator('#lista-permisos li').count()} permisos")

    # 17-18. Vista móvil (RF15)
    ctx4, p4 = nuevo_contexto(browser, movil=True)
    p4.goto(f"{BASE}/menu.php")
    p4.wait_for_selector("#lista-productos .tarjeta-producto")
    captura(p4, "17_movil_carta.png")
    login(p4, usuario, "ClaveSegura2026")
    p4.goto(url_boleta)
    p4.wait_for_selector("#sello-boleta:has-text('Pago confirmado')", timeout=20000)
    captura(p4, "18_movil_boleta.png", full=True)
    paso("Vista móvil 390 px (RF15) con APIs reales", True)

    browser.close()

resultado["errores_consola"] = [e for e in resultado["errores_consola"] if "favicon" not in e]
json.dump(resultado, open(os.path.join(OUT, "..", "ui.json"), "w"), ensure_ascii=False, indent=2)
print("errores de consola:", resultado["errores_consola"])
sys.exit(0 if all(x["ok"] for x in resultado["pasos"]) else 1)
