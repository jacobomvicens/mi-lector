"""Prueba rápida en pantalla de móvil con un EPUB inventado.
Uso: pip install playwright && playwright install chromium && python3 pruebas/humo.py"""
import functools, http.server, io, json, os, pathlib, tempfile, threading, zipfile
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PNG = (RAIZ / "iconos/icono-512.png").read_bytes()

def epub():
    b = io.BytesIO(); z = zipfile.ZipFile(b, "w"); n = 8
    z.writestr("META-INF/container.xml", '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/c.opf"/></rootfiles></container>')
    z.writestr("O/c.opf", '<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Libro de prueba</dc:title><dc:creator>Nadie</dc:creator></metadata><manifest><item id="n" href="t.ncx" media-type="application/x-dtbncx+xml"/><item id="i" href="i.png" media-type="image/png"/>' + "".join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(n)) + "</manifest><spine>" + "".join(f'<itemref idref="c{i}"/>' for i in range(n)) + "</spine></package>")
    z.writestr("O/t.ncx", '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>' + "".join(f'<navPoint><navLabel><text>{i+1}. Parte {i+1}</text></navLabel><content src="c{i}.xhtml"/></navPoint>' for i in range(n)) + "</navMap></ncx>")
    z.writestr("O/i.png", PNG)
    for i in range(n):
        ps = "".join(f"<p>Frase {k} del capítulo {i+1}: aquella tarde Marta cruzó el puente y vio a Tomás junto al faro, sin decir nada.</p>" for k in range(60))
        z.writestr(f"O/c{i}.xhtml", f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><h2>{i+1}. Parte {i+1}</h2><p><img src="i.png" alt=""/></p>{ps}</body></html>')
    z.close(); return b.getvalue()

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=RAIZ)); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://localhost:{srv.server_port}/"; errores = []
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    f = pathlib.Path(tmp) / "prueba.epub"; f.write_bytes(epub())
    b = p.chromium.launch(executable_path=os.environ.get("CHROME"), args=["--no-sandbox"])
    c = b.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True, accept_downloads=True); g = c.new_page(); g.on("pageerror", lambda e: errores.append(str(e)))
    g.goto(url); g.wait_for_timeout(1200); g.set_input_files("#file", str(f)); g.wait_for_selector("#read:not([hidden])"); g.wait_for_timeout(500)
    g.click("text=Empiezo ahora"); g.wait_for_timeout(300)
    for _ in range(5): g.touchscreen.tap(350, 600); g.wait_for_timeout(80)
    antes = g.inner_text("#pie"); frase = g.evaluate("document.elementFromPoint(195,300).textContent")
    assert g.evaluate("[...document.querySelectorAll('#flow img')].every(i=>i.naturalWidth>0)"), "imágenes"
    g.goto("about:blank"); c.set_offline(True); g.goto(url); g.wait_for_timeout(700); g.click("text=Seguir"); g.wait_for_timeout(500)
    assert g.inner_text("#pie") == antes and g.evaluate("document.elementFromPoint(195,300).textContent") == frase, "no vuelve a la misma página"
    c.set_offline(False); g.evaluate("document.getElementById('read').className=''"); g.click("#nav >> text=Glosario"); g.wait_for_timeout(300); assert g.locator('.row:has-text("Marta")').count(), "nombres detectados"
    g.click("#sx"); g.evaluate("document.getElementById('volver').click()"); g.wait_for_timeout(300)
    g.evaluate("navigator.canShare=undefined")
    with g.expect_download() as d: g.click("text=Guardar copia")
    copia = pathlib.Path(tmp) / "copia.json"; d.value.save_as(copia); assert json.loads(copia.read_text())["libros"][0]["pos"] > 0
    g2 = b.new_context(viewport={"width": 390, "height": 800}).new_page(); g2.goto(url); g2.wait_for_timeout(500)
    with g2.expect_file_chooser() as fc: g2.click("text=Recuperar copia")
    fc.value.set_files(str(copia)); g2.wait_for_timeout(400); assert g2.locator("text=Libro de prueba").count(), "recuperar copia"
    g2.set_input_files("#file", str(f)); g2.wait_for_selector("#read:not([hidden])"); g2.wait_for_timeout(600); assert g2.inner_text("#p1") == antes.split("\n")[0], "la copia conserva la página"
    # ficha de libro: extraer, comprobar, empaquetar y cargar
    import subprocess, sys, shutil
    fx = [sys.executable, str(RAIZ / "herramientas/ficha.py")]; subprocess.run(fx + ["extraer", str(f)], check=True); d = RAIZ / "trabajo/libro-de-prueba"
    (d / "imagenes_web/isla.png").write_bytes(PNG)
    (d / "ficha.json").write_text(json.dumps({"app": "mi-lector-ficha", "v": 1, "libro": {"titulo": "Libro de prueba", "autor": "Nadie"}, "desde": "1", "base": [], "hilos": {"M": ["Marta", "#8fb3c9"]}, "caps": {"1": "M|Marta|El puente|puente"}, "mapas": [{"t": "La isla", "libre": 1, "im": ["isla"], "pins": {"puente": ["El puente", 40, 60]}}], "fotos": {"Marta": "isla", "Tomás": ["isla", "8"]}, "glos": [{"nombre": "Marta", "tipo": "persona", "notas": [["", "Cruza el puente."], ["8", "SPOILER"]]}, {"nombre": "Tomás", "tipo": "persona", "notas": [["", "Está junto al faro."]]}], "poder": [["Faros", [["8", "Último", "SPOILER"]]]], "fuentes": {"isla": "prueba"}}), "utf8")
    subprocess.run(fx + ["empaquetar", str(d)], check=True); fi = RAIZ / "trabajo/libro-de-prueba.ficha.json"
    g.set_input_files("#file", str(fi)); g.wait_for_timeout(400); g.click("text=Seguir"); g.wait_for_timeout(500)
    abre = lambda n: (g.evaluate("document.getElementById('read').className=''"), g.click(f"#nav >> text={n}"), g.wait_for_timeout(500))
    abre("Mapa"); assert g.evaluate("document.querySelector('#zm img').naturalWidth") == 512 and "El puente" in g.inner_text("#sb"), "mapa de la ficha"; g.click("#sx")
    abre("Glosario"); assert "Cruza el puente" in g.inner_text("#sb") and "SPOILER" not in g.inner_text("#sb") and g.locator("#sb .mini").count() == 1, "glosario de la ficha"; g.click("#sx")
    abre("Poder"); assert "SPOILER" not in g.inner_text("#sb"), "poder adelantado"
    shutil.rmtree(d); fi.unlink()
    b.close()
assert not errores, errores
print("Todo bien")
