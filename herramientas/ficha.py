#!/usr/bin/env python3
"""Prepara la ficha de un libro. Solo usa la biblioteca estándar.

  python3 herramientas/ficha.py extraer libros/libro.epub       -> trabajo/<libro>/ (texto por capítulos, imágenes, nombres)
  python3 herramientas/ficha.py comprobar trabajo/<libro>       -> revisa ficha.json contra el texto
  python3 herramientas/ficha.py empaquetar trabajo/<libro>      -> trabajo/<libro>.ficha.json, listo para cargar en el lector
"""
import base64, collections, html, json, mimetypes, pathlib, posixpath, re, sys, unicodedata, urllib.parse, zipfile
import xml.etree.ElementTree as ET
RAIZ = pathlib.Path(__file__).resolve().parent.parent

def clave(t):  # igual que keyOf en app.js
    m = re.match(r"(?:(?:cap[ií]tulo|chapter)\s+)?(\d+)\b", t, re.I)
    if m: return m[1]
    m = re.match(r"(?:I|Interludio|Interlude)[.\- ]+(\d+)", t)
    if m: return "I." + m[1]
    m = re.match(r"(Preludio|Prelude|Prólogo|Prologue|Epílogo|Epilogue)", t)
    if m: return {"Prelude": "Preludio", "Prologue": "Prólogo", "Epilogue": "Epílogo"}.get(m[1], m[1])
    return "Extra" if re.match(r"extra chapter|cap[ií]tulo extra", t, re.I) else ""
def nombre(t): return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()).strip("-") or "libro"
def tag(e): return e.tag.split("}")[-1]

def extraer(ruta):
    z = zipfile.ZipFile(ruta); rd = lambda p: z.read(p)
    op = next(e for e in ET.fromstring(rd("META-INF/container.xml")).iter() if tag(e) == "rootfile").get("full-path")
    o = ET.fromstring(rd(op)); d = posixpath.dirname(op); J = lambda b, h: posixpath.normpath(posixpath.join(b, urllib.parse.unquote(h.split("#")[0])))
    met = {}; man = {}
    for e in o.iter():
        if tag(e) in ("title", "creator", "language") and tag(e) not in met: met[tag(e)] = (e.text or "").strip()
        if tag(e) == "item": man[e.get("id")] = (J(d, e.get("href")), e.get("media-type") or "", e.get("properties") or "")
    sp = [man[e.get("idref")][0] for e in o.iter() if tag(e) == "itemref" and e.get("idref") in man]
    tit = {}
    ncx = next((v for v in man.values() if "ncx" in v[1]), None); nav = next((v for v in man.values() if "nav" in v[2].split()), None)
    if ncx:
        for p in ET.fromstring(rd(ncx[0])).iter():
            if tag(p) != "navPoint": continue
            t = next((x.text or "" for x in p.iter() if tag(x) == "text"), ""); s = next(x.get("src") for x in p.iter() if tag(x) == "content")
            tit.setdefault(J(posixpath.dirname(ncx[0]), s), " ".join(t.split()))
    elif nav:
        for h, t in re.findall(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', rd(nav[0]).decode("utf8"), re.S): tit.setdefault(J(posixpath.dirname(nav[0]), h), " ".join(html.unescape(re.sub("<[^>]+>", "", t)).split()))
    out = RAIZ / "trabajo" / nombre(met.get("title", "")); (out / "texto").mkdir(parents=True, exist_ok=True); (out / "imagenes_del_libro").mkdir(exist_ok=True); (out / "imagenes_web").mkdir(exist_ok=True)
    idx = []; ims = []; todo = []; cap = "(antes del primer capítulo)"
    for i, p in enumerate(sp):
        if p not in z.namelist(): continue
        s = rd(p).decode("utf8", "replace"); b = s[s.find("<body"):]
        if p in tit: cap = tit[p]; idx.append({"clave": clave(cap), "titulo": cap, "archivo": f"{i:03d}.txt"})
        for im in re.findall(r'<(?:img|image)\b[^>]*?(?:src|href)="([^"]+)"', b):
            q = J(posixpath.dirname(p), im)
            if q in z.namelist() and not any(x["ruta"] == q for x in ims):
                (out / "imagenes_del_libro" / posixpath.basename(q)).write_bytes(rd(q)); ims.append({"nombre": posixpath.splitext(posixpath.basename(q))[0], "ruta": q, "kb": len(rd(q)) // 1024, "sale_en": cap})
        t = re.sub(r"</(p|h\d|div|li)>|<br[^>]*>", "\n", b); t = re.sub(r"[ \t]+", " ", html.unescape(re.sub(r"<[^>]+>", "", t))); t = re.sub(r"\n\s*\n+", "\n", t).strip()
        (out / "texto" / f"{i:03d}.txt").write_text(f"### {cap}\n{t}\n", "utf8"); todo.append((cap, t))
    c = collections.Counter(); pri = {}
    for cap, t in todo:
        for m in re.finditer(r"[a-záéíóúüñ,;] ([A-ZÁÉÍÓÚÑ][\wáéíóúüñ’'-]{2,}(?: [A-ZÁÉÍÓÚÑ][\wáéíóúüñ’'-]{2,}){0,2})", t): c[m[1]] += 1; pri.setdefault(m[1], cap)
    R = {"libro": {"titulo": met.get("title", ""), "autor": met.get("creator", "")}, "idioma": met.get("language", ""), "capitulos": idx, "imagenes": ims, "nombres": [{"nombre": n, "veces": k, "primera_vez": pri[n]} for n, k in c.most_common(400) if k > 2]}
    (out / "indice.json").write_text(json.dumps(R, ensure_ascii=False, indent=1), "utf8")
    print(f"{out}\n{len(idx)} capítulos, {len(ims)} imágenes, {len(R['nombres'])} nombres frecuentes. Mira indice.json.")

def comprobar(d):
    d = pathlib.Path(d); f = json.loads((d / "ficha.json").read_text("utf8")); I = json.loads((d / "indice.json").read_text("utf8")); mal = []
    ks = {c["clave"] for c in I["capitulos"] if c["clave"]}; txt = "\n".join(p.read_text("utf8") for p in sorted((d / "texto").glob("*.txt"))); web = {p.stem for p in (d / "imagenes_web").glob("*.*") if p.suffix != ".json"}; lib = {i["nombre"] for i in I["imagenes"]}; avisos = []
    if f.get("app") != "mi-lector-ficha": mal.append('falta "app": "mi-lector-ficha"')
    if f.get("libro") != I["libro"]: mal.append("libro.titulo y libro.autor deben ser idénticos a los de indice.json")
    def cap(k, q):
        if k and k not in ks: mal.append(f"{q}: el capítulo «{k}» no existe")
    cap(f.get("desde"), "desde")
    for g in f.get("glos", []):
        if g["tipo"] not in ("persona", "lugar", "mundo", "poder"): mal.append(f"{g['nombre']}: tipo no válido")
        if not any((x if g.get("mayus") is not False else x.lower()) in (txt if g.get("mayus") is not False else txt.lower()) for x in g.get("formas", [g["nombre"]])): mal.append(f"{g['nombre']}: no aparece en el texto")
        elif not re.search(r"(?<![^\W\d_])(?:" + "|".join(map(re.escape, g.get("formas", [g["nombre"]]))) + r")(?![^\W\d_])", txt, re.I if g.get("mayus") is False else 0): avisos.append(f"{g['nombre']}: solo sale dentro de otras palabras, así que el lector no lo enseñará nunca (revisa «formas»)")
        if not g["notas"] or g["notas"][0][0]: mal.append(f"{g['nombre']}: la primera nota debe ser de entrada, con capítulo vacío")
        cap(g.get("min"), g["nombre"]); [cap(n[0], g["nombre"]) for n in g["notas"]]
        orden = [c["clave"] for c in I["capitulos"]]; o = [orden.index(n[0]) for n in g["notas"] if n[0] in orden]
        if o != sorted(o): mal.append(f"{g['nombre']}: notas desordenadas")
    for k, v in f.get("caps", {}).items():
        cap(k, "caps")
        if v.count("|") != 3 or v.split("|")[0] not in f.get("hilos", {}): mal.append(f"caps {k}: formato «hilo|quién|dónde|chincheta»")
    for t, l in f.get("poder", []): [cap(x[0], "poder " + t) for x in l]
    usadas = [i for m in f.get("mapas", []) for i in m["im"]] + [(v if isinstance(v, str) else v[0]) for v in f.get("fotos", {}).values()]
    for i in usadas:
        if i not in lib | web: mal.append(f"imagen «{i}»: no está")
        if i in web and i not in f.get("fuentes", {}): mal.append(f"imagen «{i}»: falta su procedencia en fuentes")
    for m in f.get("mapas", []):
        cap(m.get("tras"), "mapa " + m["t"])
        for k, p in m.get("pins", {}).items():
            if len(p) > 3 and p[3] not in {g["nombre"] for g in f.get("glos", [])}: mal.append(f"mapa {m['t']}, chincheta {k}: no hay ninguna entrada «{p[3]}» en el glosario")
            if len(p) < 4 and k not in {v.split("|")[-1] for v in f.get("caps", {}).values()}: avisos.append(f"mapa {m['t']}: la chincheta {k} no saldrá nunca (ni está en caps ni apunta a una entrada)")
        if any(i in web for i in m["im"]) and not (m.get("libre") or m.get("tras")): mal.append(f"mapa {m['t']}: una imagen web necesita «libre» o «tras»")
    for n in f.get("fotos", {}):
        if n not in {g["nombre"] for g in f.get("glos", [])}: mal.append(f"fotos: «{n}» no es una entrada del glosario")
    print("\n".join("- " + x for x in mal) if mal else "Ficha correcta"); print("".join(f"Aviso: {x}\n" for x in avisos), end=""); return not mal, f, web, set(usadas)

def empaquetar(d):
    ok, f, web, us = comprobar(d); d = pathlib.Path(d)
    if not ok: sys.exit(1)
    f["imagenes"] = {}
    for p in (d / "imagenes_web").iterdir():
        if p.stem in us & web: f["imagenes"][p.stem] = {"datos": f"data:{mimetypes.guess_type(p.name)[0] or 'image/jpeg'};base64," + base64.b64encode(p.read_bytes()).decode(), "fuente": f["fuentes"][p.stem]}
    o = d.parent / (d.name + ".ficha.json"); o.write_text(json.dumps(f, ensure_ascii=False), "utf8"); print(f"{o} ({o.stat().st_size // 1024} KB)")

if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("extraer", "comprobar", "empaquetar"): sys.exit(__doc__)
    {"extraer": extraer, "comprobar": lambda d: sys.exit(0 if comprobar(d)[0] else 1), "empaquetar": empaquetar}[sys.argv[1]](sys.argv[2])
