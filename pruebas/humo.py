"""Prueba rápida en pantalla de móvil con un EPUB inventado, en Chromium y en WebKit (el motor de Safari).
Uso: pip install playwright && playwright install chromium webkit && python3 pruebas/humo.py
Solo un motor: MOTORES=webkit python3 pruebas/humo.py"""
import functools, http.server, io, json, os, pathlib, re, shutil, subprocess, sys, tempfile, threading, zipfile
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PNG = (RAIZ / "iconos/icono-512.png").read_bytes()

TIT = lambda i: {0: "Chapter 1: Parte 1", 7: "Extra Chapter: Parte 8"}.get(i, f"{i+1}. Parte {i+1}")  # también títulos en inglés
def epub():
    b = io.BytesIO(); z = zipfile.ZipFile(b, "w"); n = 8
    z.writestr("META-INF/container.xml", '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/c.opf"/></rootfiles></container>')
    z.writestr("O/c.opf", '<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Libro de prueba</dc:title><dc:creator>Nadie</dc:creator></metadata><manifest><item id="n" href="t.ncx" media-type="application/x-dtbncx+xml"/><item id="i" href="i.png" media-type="image/png"/>' + "".join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(n)) + "</manifest><spine>" + "".join(f'<itemref idref="c{i}"/>' for i in range(n)) + "</spine></package>")
    z.writestr("O/t.ncx", '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>' + "".join(f'<navPoint><navLabel><text>{TIT(i)}</text></navLabel><content src="c{i}.xhtml"/></navPoint>' for i in range(n)) + "</navMap></ncx>")
    z.writestr("O/i.png", PNG)
    for i in range(n):
        ps = "".join(f"<p>Frase {k} del capítulo {i+1}: aquella tarde Marta cruzó el puente y vio a Tomás junto al faro, sin decir nada.</p>" for k in range(60))
        z.writestr(f"O/c{i}.xhtml", f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><h2>{TIT(i)}</h2><p><img src="i.png" alt=""/></p>{ps}</body></html>')
    z.close(); return b.getvalue()

def publicacion():
    """Que sw.js guarde todos los archivos del lector y que VERSION suba si algo ha cambiado desde lo publicado."""
    sw = (RAIZ / "sw.js").read_text("utf8"); ver = re.search(r'VERSION = "([^"]+)"', sw)[1]; base = re.findall(r'"([^"]+)"', re.search(r"BASE = \[(.*?)\]", sw)[1])
    falta = [u for u in base if u != "./" and not (RAIZ / u).exists()]; assert not falta, f"sw.js: en BASE hay archivos que no existen: {falta}"
    propios = ["index.html", "manifest.webmanifest"] + [p.name for p in RAIZ.glob("*.js") if p.name != "sw.js"] + [f"{d}/{p.name}" for d in ("iconos", "lib") for p in (RAIZ / d).glob("*")]
    sin = [u for u in propios if u not in base]; assert not sin, f"Añade a BASE en sw.js: {sin}"
    git = lambda *a: subprocess.run(["git", "-C", str(RAIZ), *a], capture_output=True, text=True)
    pub = git("show", "origin/main:sw.js")
    if pub.returncode: return print("Aviso: no puedo comparar con lo publicado (falta git u origin/main).")
    if re.search(r'VERSION = "([^"]+)"', pub.stdout)[1] == ver:
        cambiados = git("diff", "--name-only", "origin/main", "--", *[u for u in base if u != "./"]).stdout.split()
        assert not cambiados, f"Han cambiado {cambiados} desde lo publicado y VERSION sigue en «{ver}»: súbela en sw.js o los móviles seguirán con la versión vieja"

def prueba(b, url, tmp, f):
    errores = []
    c = b.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True, accept_downloads=True); g = c.new_page(); g.on("pageerror", lambda e: errores.append(str(e)))
    g.goto(url); g.wait_for_timeout(1200); g.set_input_files("#file", str(f)); g.wait_for_selector("#read:not([hidden])"); g.wait_for_timeout(500)
    g.click("text=Empiezo ahora"); g.wait_for_timeout(300)
    # deslizando: capítulo entero, llegar al final de golpe cuenta como leído y hay botones para cambiar de capítulo
    baja = lambda y: (g.evaluate("y => { const p = document.getElementById('page'); p.scrollTop = y < 0 ? p.scrollHeight : y; }", y), g.wait_for_timeout(350)); leido = lambda: g.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pos-'))))[1]")
    cap = g.inner_text("#p1"); assert g.evaluate("document.getElementById('page').className") == "sc" and not g.locator("#ante").is_visible(), "modo de deslizar"
    baja(900); medio = leido(); baja(-1); assert "Cap. 100 %" in g.inner_text("#p2") and leido() > medio > 0, "deslizar no apunta lo leído"
    g.tap("#sigu"); g.wait_for_timeout(300); assert g.inner_text("#p1") != cap and g.evaluate("document.getElementById('page').scrollTop") == 0, "capítulo siguiente"
    g.tap("#ante"); g.wait_for_timeout(300); assert g.inner_text("#p1") == cap and g.evaluate("document.getElementById('page').scrollTop") == 0, "capítulo anterior"
    g.evaluate("document.getElementById('read').className=''"); g.click("#bAa"); g.click("text=Por páginas"); g.wait_for_timeout(300); g.click("#sx"); g.evaluate("document.getElementById('read').className='off'"); g.wait_for_timeout(300)
    for _ in range(5): g.touchscreen.tap(350, 600); g.wait_for_timeout(80)
    # tocar a la izquierda va atrás siempre, también al capítulo anterior, y el pie dice la página
    pag = lambda: [int(x) for x in re.search(r"Pág\. (\d+) de (\d+)", g.inner_text("#p2")).groups()]; tocar = lambda x: (g.touchscreen.tap(x, 400), g.wait_for_timeout(120))
    assert pag()[0] == 6, "número de página"; tocar(110); assert pag()[0] == 5, "tocar a la izquierda no va a la página anterior"; tocar(350)
    cap = g.inner_text("#p1"); total = pag()[1]; [tocar(350) for _ in range(total - 5)]; assert g.inner_text("#p1") != cap and pag()[0] == 1, "página al cambiar de capítulo"
    tocar(110); assert g.inner_text("#p1") == cap and pag() == [total, total], "atrás desde el principio de un capítulo"; [tocar(110) for _ in range(total - 6)]; assert pag()[0] == 6
    antes = g.inner_text("#pie"); frase = g.evaluate("document.elementFromPoint(195,300).textContent")
    assert g.evaluate("[...document.querySelectorAll('#flow img')].every(i=>i.naturalWidth>0)"), "imágenes"
    g.goto("about:blank"); c.set_offline(True); g.goto(url); g.wait_for_timeout(700); g.click("text=Seguir"); g.wait_for_timeout(500)
    assert g.inner_text("#pie") == antes and g.evaluate("document.elementFromPoint(195,300).textContent") == frase, "no vuelve a la misma página"
    c.set_offline(False); g.evaluate("document.getElementById('read').className=''"); g.click("#nav >> text=Glosario"); g.wait_for_timeout(300); assert g.locator('.row:has-text("Marta")').count(), "nombres detectados"
    g.click("#sx")
    # buscar: lo no leído no enseña texto
    g.evaluate("document.getElementById('read').className=''"); g.click("#bBus"); g.fill("#bq", "del capítulo 8"); g.wait_for_timeout(500); assert "Sin resultados" in g.inner_text("#sb"), "buscar solo en lo leído"
    g.click("#sb >> text=Todo el libro"); g.wait_for_timeout(300); t = g.inner_text("#sb"); assert "sin leer" in t and "Marta" not in t, "buscar en todo el libro enseña texto sin leer"; g.click("#sx")
    g.evaluate("document.getElementById('volver').click()"); g.wait_for_timeout(300)
    g.evaluate("navigator.canShare=undefined")
    with g.expect_download() as d: g.click("text=Guardar copia")
    copia = pathlib.Path(tmp) / "copia.json"; d.value.save_as(copia); assert json.loads(copia.read_text("utf8"))["libros"][0]["pos"] > 0
    g2 = b.new_context(viewport={"width": 390, "height": 800}).new_page(); g2.goto(url); g2.wait_for_timeout(500)
    with g2.expect_file_chooser() as fc: g2.click("text=Recuperar copia")
    fc.value.set_files(str(copia)); g2.wait_for_timeout(400); assert g2.locator("text=Libro de prueba").count(), "recuperar copia"
    g2.set_input_files("#file", str(f)); g2.wait_for_selector("#read:not([hidden])"); g2.wait_for_timeout(600); assert g2.inner_text("#p1") == antes.split("\n")[0], "la copia conserva la página"
    # ficha de libro: extraer, comprobar, empaquetar y cargar
    fx = [sys.executable, str(RAIZ / "herramientas/ficha.py")]; subprocess.run(fx + ["extraer", str(f)], check=True); d = RAIZ / "trabajo/libro-de-prueba"
    (d / "imagenes_web/isla.png").write_bytes(PNG)
    # «Tom» solo está dentro de «Tomás»: no debe salir en el glosario
    (d / "ficha.json").write_text(json.dumps({"app": "mi-lector-ficha", "v": 1, "libro": {"titulo": "Libro de prueba", "autor": "Nadie"}, "desde": "1", "base": [], "hilos": {"M": ["Marta", "#8fb3c9"]}, "caps": {"1": "M|Marta|El puente|puente"}, "mapas": [{"t": "La isla", "libre": 1, "im": ["isla"], "pins": {"puente": ["El puente", 40, 60], "faro": ["El faro", 20, 20, "Tomás"], "cueva": ["La cueva", 70, 20, "Tom"]}}], "fotos": {"Marta": "isla", "Tomás": ["isla", "Extra"]}, "glos": [{"nombre": "Marta", "tipo": "persona", "notas": [["", "Cruza el puente."], ["Extra", "SPOILER"]]}, {"nombre": "Tomás", "tipo": "persona", "notas": [["", "Está junto al faro."]]}, {"nombre": "Tom", "tipo": "persona", "notas": [["", "NOMBRE CORTO"]]}], "poder": [["Faros", [["Extra", "Último", "SPOILER"]]]], "fuentes": {"isla": "prueba"}}), "utf8")
    subprocess.run(fx + ["empaquetar", str(d)], check=True); fi = RAIZ / "trabajo/libro-de-prueba.ficha.json"
    g.set_input_files("#file", str(fi)); g.wait_for_timeout(400); g.click("text=Seguir"); g.wait_for_timeout(500)
    abre = lambda n: (g.evaluate("document.getElementById('read').className=''"), g.click(f"#nav >> text={n}"), g.wait_for_timeout(500))
    abre("Mapa"); assert g.evaluate("document.querySelector('#zm img').naturalWidth") == 512 and "El puente" in g.inner_text("#sb"), "mapa de la ficha"; m = g.inner_text("#zm"); assert "El puente" in m and "El faro" in m and "La cueva" not in m, "chinchetas del mapa"; g.click("#sx")
    abre("Glosario"); t = g.inner_text("#sb"); assert "Cruza el puente" in t and "SPOILER" not in t and g.locator("#sb .mini").count() == 1, "glosario de la ficha"
    assert "NOMBRE CORTO" not in t, "un nombre sale antes de tiempo por estar dentro de otra palabra"; g.click("#sx")
    abre("Poder"); assert "SPOILER" not in g.inner_text("#sb"), "poder adelantado"
    shutil.rmtree(d); fi.unlink()
    return errores

publicacion()
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(type("H", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None}), directory=RAIZ)); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://localhost:{srv.server_port}/"
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    f = pathlib.Path(tmp) / "prueba.epub"; f.write_bytes(epub())
    lanza = {"chromium": lambda: p.chromium.launch(executable_path=os.environ.get("CHROME"), args=["--no-sandbox"]), "webkit": lambda: p.webkit.launch()}
    for motor in os.environ.get("MOTORES", "chromium webkit").split():
        b = lanza[motor]()
        try: errores = prueba(b, url, tmp, f)
        except AssertionError as e: sys.exit(f"Falla en {motor}: {e}")
        finally: b.close()
        assert not errores, f"{motor}: {errores}"
        print(f"{motor}: bien")
print("Todo bien")
