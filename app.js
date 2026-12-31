{
const $ = i => document.getElementById(i), R = document.documentElement;
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n.startsWith("on") ? e[n] = v : n === "class" ? e.className = v : n === "text" ? e.textContent = v : n.startsWith("aria-") ? e.setAttribute(n, v) : v === true ? e.setAttribute(n, "") : v != null && v !== false && e.setAttribute(n, v); e.append(...k.flat().filter(x => x != null && x !== false)); return e; };
const row = (t, s, f, c = "") => el("button", { class: "row " + c, onclick: f }, t, s && el("small", { text: s }));
const btn = (t, f, c = "") => el("button", { class: "b " + c, onclick: f, text: t });
const now = () => Date.now(), uid = () => now().toString(36) + Math.random().toString(36).slice(2, 6);
const hoy = (d = new Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const mins = m => m < 1 ? "menos de 1 min" : m < 60 ? Math.round(m) + " min" : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- guardar ---------- */
let dbp; const mem = {};
const idb = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("mi-lector", 1); r.onupgradeneeded = () => { r.result.createObjectStore("f"); r.result.createObjectStore("k"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (s, m, f) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
const get = (s, k) => tx(s, "readonly", o => o.get(k)).catch(() => mem[s + k]);
const put = (s, k, v) => { mem[s + k] = v; return tx(s, "readwrite", o => o.put(v, k)); };
const DEF = { id: "ajustes", up: 0, tema: "noche", fs: 19, lh: 1.6, mg: 22, ff: "lit", just: true, modo: "des", dim: 0, warm: 35, lam: "suave", cpm: 1000, on: { term: true, glos: true, map: true, pod: true, mis: true, est: true, cla: true, desc: true, oculta: true, pie: true } };
let S = structuredClone(DEF), LB = {}, D = { id: "dias", up: 0, d: {} }, B = null, K = null; // ajustes, libros, días, libro abierto, contenido
let cloud = null; const pend = {}, tim = {};
// si el navegador no deja guardar (móvil lleno, por ejemplo), avisa como mucho una vez por minuto
let fz = 0; const fallo = () => { if (window.claude || now() - fz < 6e4) return; fz = now(); toast("No se ha podido guardar en este móvil. Puede que esté lleno: libera espacio y guarda una copia.", "Guardar copia", exportar, 0, 1); };
const save = (o, fast) => { o.up = now(); put("k", o.id, structuredClone(o)).catch(fallo); if (cloud) { pend[o.id] = o; clearTimeout(tim[o.id]); tim[o.id] = setTimeout(() => flush(o.id), fast ? 100 : 1500); } };
const busy = {};
const flush = async id => { const o = pend[id]; if (!o || busy[id]) return; delete pend[id]; busy[id] = 1; try { await cloud.doc(id).set(JSON.parse(JSON.stringify(o))); } catch { pend[id] ||= o; } busy[id] = 0; };
addEventListener("visibilitychange", () => { if (document.hidden) { tick(); if (B) save(B, 1); Object.keys(pend).forEach(flush); } else last = now(); });
async function sync() {
  try {
    if (!window.claude?.use) return; const [db, us] = await Promise.all([claude.use("db"), claude.use("user")]), me = await us?.id(); if (!db || !me) return;
    const col = db.collection("data/users/" + me), q = await col.get(); if (q.metadata?.fromCache && !q.docs.length) return;
    cloud = col; const seen = {};
    for (const s of q.docs) {
      const v = structuredClone(s.data()); if (!v?.id) continue; seen[v.id] = 1;
      const mine = v.id === "ajustes" ? S : v.id === "dias" ? D : LB[v.id]; if (mine && mine.up >= v.up) { if (mine.up > v.up) save(mine); continue; }
      if (B && v.id === B.id) { if ((v.pt || 0) > (B.pt || 0) + 2000) { B.far = v.far; goto_(v.pos); } continue; }
      if (v.id === "ajustes") { S = { ...DEF, ...v, on: { ...DEF.on, ...v.on } }; look(); } else if (v.id === "dias") D = v; else LB[v.id] = v;
      put("k", v.id, v).catch(() => {});
    }
    for (const o of [S, D, ...Object.values(LB)]) if (o.up && !seen[o.id]) save(o);
    if (!B) lib();
  } catch {}
}

/* ---------- imágenes: bytes guardados, pintadas como data: ---------- */
const data = o => { const u = new Uint8Array(o.b); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return `data:${o.m};base64,${btoa(t)}`; };
const bytes = async o => { if (!(o instanceof Blob)) return o?.b ? o : null; try { const b = await Promise.race([o.arrayBuffer(), new Promise((_, no) => setTimeout(no, 3000))]); return b.byteLength ? { m: o.type || "image/jpeg", b } : null; } catch { return null; } };
const img = s => K.iu[s] ||= data(K.imgs[s]);

/* ---------- avisos y paneles ---------- */
let tt; const toast = (m, a, f, ms = 4500, fijo) => { const t = $("toast"); t.dataset.fijo = fijo ? 1 : ""; t.replaceChildren(el("span", { text: m }), ...(a ? [btn(a, () => { t.hidden = true; f(); }, "hot")] : [])); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, fijo ? 6e4 : a ? 9000 : ms); };
const sheet = (t, kids, full) => { if (!$("toast").dataset.fijo) $("toast").hidden = true; $("st").textContent = t; $("sb").replaceChildren(...kids.flat().filter(Boolean)); $("sb").scrollTop = 0; $("sheet").className = full ? "full" : ""; $("sheet").hidden = false; };
const shut = () => { $("sheet").hidden = true; $("sb").replaceChildren(); if (B && K?.av) { const f = K.av; K.av = null; setTimeout(f, 600); } };
$("sx").onclick = shut; $("sheet").onclick = e => { if (e.target === $("sheet")) shut(); };

/* ---------- biblioteca ---------- */
const url = {}; const cover = async (b, img) => { try { if (!url[b.id]) { const c = await bytes(await get("f", "c" + b.id)); if (!c) throw 0; url[b.id] = data(c); } img.src = url[b.id]; } catch { img.replaceWith(el("div", { class: "cov", text: b.title })); } };
const cov = b => { const i = el("img", { class: "cov", alt: "" }); i.onerror = () => i.replaceWith(el("div", { class: "cov", text: b.title })); cover(b, i); return i; };
const pct = b => b.tot ? Math.round(100 * b.far / b.tot) : 0;
const EST = { pend: "Pendiente", ley: "Leyendo", fin: "Leído", aban: "Aparcado" };
function lib() {
  const L = Object.values(LB).filter(b => !b.del).sort((a, b) => (b.last || 0) - (a.last || 0)); $("vacio").hidden = L.length > 0; $("add").hidden = !L.length;
  if (!L.length) return $("libros").replaceChildren();
  const h = L[0], g = L.slice(1), left = (h.tot - h.far) / S.cpm;
  const hero = el("section", { id: "hero" }, el("button", { onclick: () => abrir(h.id), "aria-label": "Abrir " + h.title }, cov(h)), el("div", {}, el("h2", { text: h.title }), el("p", { class: "dim", text: h.author }), el("div", { class: "bar" }, el("i", { style: `width:${pct(h)}%` })), el("p", { class: "dim s", text: `${pct(h)} % · quedan ${mins(left)}` }), el("div", { class: "acts" }, btn(h.far ? "Seguir" : "Empezar", () => abrir(h.id), "hot"), btn("Opciones", () => ficha(h)))));
  const ds = [...Array(7)].map((_, i) => { const d = new Date; d.setDate(d.getDate() - 6 + i); return [("DLMXJVS")[d.getDay()], (D.d[hoy(d)] || 0) / 60]; }), mx = Math.max(20, ...ds.map(d => d[1])), wk = ds.reduce((a, d) => a + d[1], 0);
  $("libros").replaceChildren(hero, ...(S.on.est ? [el("h3", { text: wk < 1 ? "Aún no has leído esta semana" : `${mins(wk)} de lectura en 7 días` }), el("div", { id: "dias" }, ds.map(([l, m]) => el("div", {}, el("i", { class: m >= 1 ? "on" : "", style: `height:${Math.round(42 * m / mx)}px` }), l)))] : []), ...(g.length ? [el("h3", { text: "Tu biblioteca" }), el("div", { id: "grid" }, g.map(b => el("button", { onclick: () => abrir(b.id) }, cov(b), el("b", { text: b.title }), el("span", { text: b.st === "ley" ? pct(b) + " %" : EST[b.st] }))))] : []));
}
function ficha(b) {
  sheet(b.title, [el("p", { class: "dim", text: "Estado" }), el("div", { class: "chips" }, Object.entries(EST).map(([k, t]) => el("button", { "aria-pressed": b.st === k, text: t, onclick: () => { b.st = k; save(b); ficha(b); lib(); } }))),
  row("Volver a cargar el archivo", "Conserva tu avance y tus notas", () => $("file").click()),
  row("Quitar de la biblioteca", "Borra el libro, el avance y las notas", () => sheet("¿Quitar el libro?", [el("p", { text: `Se borrará «${b.title}» con sus notas y su avance. No se puede deshacer.` }), el("div", { class: "acts" }, btn("Quitar", async () => { b.del = 1; for (const k of ["bms", "hls", "mys", "own", "rk"]) b[k] = []; save(b, 1); for (const p of ["b", "c", "p", "g"]) await tx("f", "readwrite", o => o.delete(p + b.id)).catch(() => {}); shut(); lib(); }, "hot"), btn("Cancelar", () => ficha(b)))]))]);
}
$("add").onclick = $("add2").onclick = () => $("file").click();
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return "b" + h.toString(36); };
$("file").onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ""; shut(); let ult;
  for (const f of fs) try {
    if (/\.json$/i.test(f.name)) { await ponFicha(f); continue; }
    toast("Abriendo " + f.name, "", 0, 1e6);
    const x = await leerArchivo(f, p => toast(`Preparando el libro: ${Math.round(p * 100)} %`, "", 0, 1e6)), id = hash(x.title + "|" + x.author), full = x.parts.map(p => p.t).join("\n"), cv = x.imgs[x.cover];
    if (!full.trim()) throw Error("El libro no tiene texto que se pueda leer.");
    try { await put("f", "b" + id, { parts: x.parts, toc: x.toc, imgs: x.imgs }); if (cv) await put("f", "c" + id, cv); } catch { toast("No cabe en el almacenamiento del navegador: se abrirá solo por esta vez.", "", 0, 7000); }
    delete url[id]; const o = LB[id];
    LB[id] = { id, title: x.title, author: x.author, series: x.series, st: "pend", pos: 0, far: 0, bms: [], hls: [], mys: [], own: [], rep: [], rk: [], pins: [], mapas: [], secs: 0, ...o, del: 0, tot: full.length, last: now() }; save(LB[id], 1); ult = id; navigator.storage?.persist?.().catch(() => {});
    $("toast").hidden = true;
  } catch (er) { toast(er.message || "No se ha podido abrir el archivo.", "", 0, 8000); }
  lib(); if (ult && fs.length === 1) abrir(ult);
};

/* ---------- fichas: glosario, mapas y poderes de cada libro (formato en docs/FICHA.md) ---------- */
const leeFicha = j => { if (!j) return null; const web = {}; for (const [k, o] of Object.entries(j.imagenes || {})) { const [c, d] = o.datos.split(","), b = atob(d), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); web["web/" + k + ".img"] = { m: c.slice(5).split(";")[0], b: u.buffer }; }
  return { ...j, web, glos: j.glos.map(g => [g.nombre, g.tipo, new RegExp("(?<![\\p{L}])(?:" + (g.formas || [g.nombre]).map(rx).join("|") + ")(?![\\p{L}])", g.mayus === false ? "iu" : "u"), g.notas, g.min]) }; };
async function ponFicha(f) {
  const j = JSON.parse(await f.text()); if (j.app === "mi-lector") throw Error("Eso es una copia de seguridad. Usa «Recuperar copia»."); if (j.app !== "mi-lector-ficha") throw Error("Ese archivo no es una ficha de libro.");
  leeFicha(j); const id = hash(j.libro.titulo + "|" + j.libro.autor); await put("f", "g" + id, j); toast(LB[id] && !LB[id].del ? `Ficha puesta en «${j.libro.titulo}»` : `Ficha guardada. Se usará al cargar «${j.libro.titulo}».`, "", 0, 6000);
}

/* ---------- abrir ---------- */
const SUELTOS = { preludio: "Preludio", prelude: "Preludio", "prólogo": "Prólogo", prologue: "Prólogo", "epílogo": "Epílogo", epilogue: "Epílogo" };
const keyOf = t => { // «12», «Capítulo 12», «Chapter 12», «Interlude 3», «Extra Chapter»… Igual que clave() en ficha.py
  let m = t.match(/^(?:(?:cap[ií]tulo|chapter)\s+)?(\d+)\b/i); if (m) return m[1];
  m = t.match(/^(?:I[.\- ]+|(?:Interludio|Interlude)[.\- ]+)(\d+)/); if (m) return "I." + m[1];
  m = t.match(/^(Preludio|Prelude|Prólogo|Prologue|Epílogo|Epilogue)/); if (m) return SUELTOS[m[1].toLowerCase()];
  return /^(?:extra chapter|cap[ií]tulo extra)/i.test(t) ? "Extra" : "";
};
const nomCap = k => /^\d/.test(k) ? "capítulo " + k : /^I\./.test(k) ? "interludio " + k.slice(2) : k === "Extra" ? "capítulo extra" : k.toLowerCase();
const idioma = t => { const s = t.slice(t.length >> 2, (t.length >> 2) + 40000), n = r => (s.match(r) || []).length; return n(/\b(?:the|and|was|of)\b/gi) > n(/\b(?:que|los|una|del)\b/gi) ? "en" : "es"; };
async function abrir(id) {
  const f = await get("f", "b" + id); if (!f) return toast("El archivo no está en este dispositivo. Tu avance y tus notas sí.", "Cargar EPUB", () => $("file").click());
  let malas = 0; if (Object.values(f.imgs).some(o => o instanceof Blob)) { const n = {}; for (const [k, o] of Object.entries(f.imgs)) { const x = malas > 1 ? null : await bytes(o); x ? n[k] = x : malas++; } f.imgs = n; if (!malas) put("f", "b" + id, f).catch(() => {}); }
  B = LB[id]; if (B.st !== "fin") B.st = "ley"; const away = B.last && B.up && B.far && now() - B.last > 3 * 864e5; B.last = now();
  K = { ...f, cum: [], full: f.parts.map(p => p.t).join("\n"), pack: leeFicha(await get("f", "g" + id)) || (window.PACKS || []).find(p => p.re.test(B.title)), iu: {}, sample: smp, fotos: await get("f", "p" + id) || {} }; let c = 0; for (const p of f.parts) { K.cum.push(c); c += p.t.length + 1; }
  if (K.pack?.web) K.imgs = { ...K.imgs, ...K.pack.web };
  K.ch = f.toc.map((t, n) => ({ ...t, n, a: K.cum[t.i], z: 0, k: keyOf(t.t) })); K.ch.forEach((h, n) => { h.b = K.ch[n + 1]?.a ?? c; let i = h.i; h.z = K.cum[i] + f.parts[i].t.length; for (let j = i; j < (K.ch[n + 1]?.i ?? f.parts.length); j++) if (f.parts[j].t.length > 200) h.z = K.cum[j] + f.parts[j].t.length; });
  K.by = {}; for (const h of K.ch) if (h.k) K.by[h.k] ??= h;
  K.ini = K.pack ? K.by[K.pack.desde]?.a ?? 0 : 0;
  // primera vez que sale cada nombre; la «u» se conserva: sin ella «Sil» saldría ya en «Silencio». Si no sale nunca, no se enseña (salvo en «base»)
  K.ents = (K.pack?.glos || []).map(([name, type, re, notes, min]) => { const r = new RegExp(re.source, re.flags.replace("g", "") + "g"); r.lastIndex = Math.max(K.ini, min ? K.by[min]?.a ?? 0 : 0); const m = r.exec(K.full); return { name, type, re, notes, base: K.pack.base?.includes(name), at: m ? m.index : Infinity, end: m ? m.index + m[0].length : Infinity }; });
  K.prim = (K.pack && K.by[K.pack.desde]) || K.ch.find(h => h.b - h.a > 1500 && !/agradec|dedicat|copyright|cr[eé]ditos|sinopsis|[ií]ndice|contents|acknowledg|prefacio/i.test(h.t)) || K.ch[0];
  save(B); shut(); $("lib").style.display = "none"; $("read").hidden = false; $("read").className = "off"; $("tit").textContent = B.title; nav(); cur = -1; goto_(B.pos); last = now(); t0 = now(); wake();
  const hueco = B.far - B.pos > Math.max(6000, K.full.length * .015) && B.pos >= K.prim.a && B.okFar !== B.far;
  if (hueco) descuadre(); else if (!B.ask && B.far < Math.max(3000, K.full.length * .01)) porDonde(); else if (away) toast("Hace días que no abres este libro.", "¿Dónde iba?", repaso);
  if (malas || !Object.keys(f.imgs).length && /<img/.test(f.parts.map(p => p.h).join(""))) K.av = () => toast("Las imágenes no se guardaron bien en este móvil. Vuelve a cargar el EPUB una vez; no pierdes nada.", "Cargar EPUB", () => $("file").click(), 0, 1);
  if (K.av && $("sheet").hidden) { K.av(); K.av = null; }
}
$("volver").onclick = () => { tick(); save(B, 1); B = null; $("read").hidden = true; $("lib").style.display = ""; lib(); };
let wl; const wake = async () => { try { wl = await navigator.wakeLock?.request("screen"); } catch {} };

/* ---------- página ---------- */
let cur = -1, N = [], W = 0, H = 0, G = 0, pgN = 0, pgT = 1, A = 0, Z = 0; const P = $("page"), F = $("flow");
const loc = g => { let a = 0, b = K.cum.length - 1; while (a < b) { const m = a + b + 1 >> 1; K.cum[m] <= g ? a = m : b = m - 1; } return a; };
const chOf = g => { let r = null; for (const h of K.ch) if (h.a <= g) r = h; else break; return r; };
const hecho = k => !k || (K.by[k] ? B.far >= K.by[k].z - 4 : false);
function look() {
  R.dataset.tema = S.tema; R.dataset.lam = S.lam; const s = R.style, q = getComputedStyle(R);
  s.setProperty("--fs", S.fs + "px"); s.setProperty("--lh", S.lh); s.setProperty("--al", S.just ? "justify" : "left"); s.setProperty("--ff", { lit: "Literata,Georgia,serif", atk: '"Atkinson Hyperlegible",system-ui,sans-serif', sis: "system-ui,sans-serif", geo: "Georgia,serif" }[S.ff]);
  s.setProperty("--tx", S.tema === "sepia" ? "var(--ink)" : `color-mix(in srgb,var(--ink),#c9834e ${S.warm * .7}%)`); $("velo").style.opacity = S.dim / 100;
}
function medir() {
  const c = getComputedStyle(R), px = v => { const d = el("div", { style: `position:fixed;height:${c.getPropertyValue(v) || "0px"}` }); document.body.append(d); const h = d.offsetHeight; d.remove(); return h; };
  const w = Math.min(innerWidth, 720), top = 22 + px("--t"), bot = 38 + px("--b"); W = Math.floor(w - 2 * S.mg); H = innerHeight - top - bot; const lh = S.fs * S.lh; H = Math.floor(H / lh) * lh; G = 40;
  const lado = Math.floor((innerWidth - W) / 2); P.style.cssText = S.modo === "pag" ? `left:${lado}px;width:${W}px;top:${top}px;height:${H}px` : `left:0;width:100%;padding:0 ${lado}px;top:${top}px;height:${innerHeight - top - bot}px`; // al deslizar, los márgenes también responden al dedo
  P.className = S.modo === "pag" ? "" : "sc"; R.style.setProperty("--ph", Math.floor(H) + "px");
  F.style.cssText = S.modo === "pag" ? `column-width:${W}px;column-gap:${G}px;column-fill:auto;height:${H}px` : "";
}
const vecino = d => { let i = cur + d; while (K.parts[i] && !K.parts[i].h) i += d; return K.parts[i] ? i : -1; }; // parte con texto anterior o siguiente
function pinta(i) {
  cur = i; F.innerHTML = K.parts[i].h; F.lang = K.lang ||= idioma(K.full);
  for (const im of F.querySelectorAll("img")) { const s = im.dataset.s; if (K.imgs[s]) { im.src = img(s); im.onload = () => { if (im.naturalHeight > im.naturalWidth) im.classList.remove("cab"); clearTimeout(rel); rel = setTimeout(() => cur === i && situa(B.pos), 30); }; } else im.remove(); }
  const s1 = vecino(1), esCap = j => K.ch.some(h => h.i === j); $("ante").hidden = vecino(-1) < 0; $("sigu").textContent = s1 < 0 ? "Terminar el libro" : esCap(s1) ? "Capítulo siguiente" : "Seguir leyendo"; $("ante").textContent = esCap(i) ? "Capítulo anterior" : "Parte anterior";
  N = []; let s = 0; const w = document.createTreeWalker(F, 4), reg = (B.rep || []).filter(r => r[0]).map(([a, b]) => [new RegExp(rx(a), "g"), b]);
  for (let n; n = w.nextNode();) { const l = n.length; N.push({ n, s, l }); s += l; for (const [a, b] of reg) if (a.test(n.data)) n.data = n.data.replace(a, b); }
}
let rel;
const pt = o => { let a = 0, b = N.length - 1; while (a < b) { const m = a + b + 1 >> 1; N[m].s <= o ? a = m : b = m - 1; } const x = N[a]; if (!x) return null; const d = clamp(o - x.s, 0, x.l); return [x.n, x.n.length === x.l ? d : Math.round(d * x.n.length / x.l)]; };
const off = (n, o) => { if (n.nodeType !== 3) { const w = document.createTreeWalker(F, 4); let k = n.childNodes[o] || n, x; while (x = w.nextNode()) if (k.contains(x) || k.compareDocumentPosition(x) & 4) { n = x; o = 0; break; } } const x = N.find(x => x.n === n); return x ? x.s + (n.length === x.l ? o : Math.round(o * x.l / (n.length || 1))) : null; };
const rng = (a, b) => { const x = pt(a), y = pt(b); if (!x || !y) return null; const r = document.createRange(); r.setStart(...x); r.setEnd(...y); return r; };
const sitio = o => { for (let k = o; k >= Math.max(0, o - 40); k--) { const p = pt(k); if (!p) return 0; const r = document.createRange(); r.setStart(p[0], Math.min(p[1], p[0].length)); r.setEnd(p[0], Math.min(p[1] + 1, p[0].length)); const q = r.getClientRects()[0]; if (q && (q.width || q.height)) { const b = P.getBoundingClientRect(); return S.modo === "pag" ? Math.floor((q.left - b.left + P.scrollLeft + 2) / (W + G)) : q.top - b.top + P.scrollTop; } } return 0; };
const prim = v => { const L = K.parts[cur].t.length; let a = 0, b = L; while (a < b) { const m = a + b >> 1; sitio(m) >= v ? b = m : a = m + 1; } return a; }; // primer carácter en la página o altura v
function situa(g) {
  const o = clamp(g - K.cum[cur], 0, K.parts[cur].t.length);
  if (S.modo === "pag") { pgT = Math.max(1, Math.round((F.scrollWidth + G) / (W + G))); pgN = clamp(sitio(o), 0, pgT - 1); P.scrollLeft = pgN * (W + G); } else P.scrollTop = o ? sitio(o) - 4 : 0;
  visto(); marcas();
}
function visto(av) {
  const L = K.parts[cur].t.length, c = K.cum[cur];
  if (S.modo === "pag") { A = c + (pgN ? prim(pgN) : 0); Z = c + (pgN >= pgT - 1 ? L : prim(pgN + 1)); } else { A = c + (P.scrollTop < 8 ? 0 : prim(P.scrollTop)); Z = c + (P.scrollTop + P.clientHeight >= P.scrollHeight - 8 ? L : prim(P.scrollTop + P.clientHeight)); }
  if (av || A <= B.far + 3) if (A <= B.far + 3 && Z > B.far) B.far = Z;
  pie();
}
// Página dentro del capítulo. Si el capítulo ocupa varios archivos, las páginas de los otros se calculan por su longitud.
function pagina(h) {
  const c = K.cum[cur], L = K.parts[cur].t.length, est = (a, b) => { let s = 0; for (let i = a; i < b; i++) if (K.parts[i].h) s += Math.max(1, Math.ceil(K.parts[i].t.length * pgT / Math.max(L, 1))); return s; };
  if (!h) return [pgN + 1, pgT];
  const a = h.a > c ? sitio(h.a - c) : 0, z = h.z < c + L ? Math.max(a, sitio(Math.max(0, h.z - 2 - c))) : pgT - 1, pre = h.a < c ? est(loc(h.a), cur) : 0, post = h.z > c + L + 1 ? est(cur + 1, loc(h.z - 2) + 1) : 0;
  return [pre + Math.max(0, pgN - a) + 1, pre + Math.max(z, pgN) - a + 1 + post];
}
function pie() {
  const h = chOf(A), vel = S.cpm, q = h ? Math.max(0, h.z - Z) / vel : 0; $("pie").hidden = !S.on.pie;
  const pc = h ? clamp(Math.floor(100 * (Z - h.a) / Math.max(1, h.z - h.a)), 0, 100) : 0, lib = Math.floor(100 * A / K.full.length) + " %"; $("p1").textContent = h ? h.t : ""; const pg = S.modo === "pag" ? pagina(h) : 0; $("p2").textContent = `${pg ? `Pág. ${pg[0]} de ${pg[1]} · ` : ""}${!pg && h ? `Cap. ${pc} % · ` : ""}${q >= 1 ? Math.round(q) + " min · " : ""}${!pg ? "Libro " : ""}${lib}`;
  $("rg").value = 1000 * A / K.full.length; $("rgt").textContent = Math.floor(100 * A / K.full.length) + " %"; $("bMar").style.color = B.bms.some(m => m.g >= A && m.g < Math.max(Z, A + 1)) ? "var(--hot)" : "";
}
function goto_(g, salto) {
  g = clamp(g, 0, K.full.length - 1); const i = loc(g); if (salto) antes = B.pos;
  if (i !== cur || !N.length) { medir(); pinta(i); } B.pos = g; situa(g); guarda();
  if (salto && A > B.far + 3) toast("Has saltado más allá de lo leído.", "Voy por aquí", () => { B.far = A; visto(1); save(B); marcas(); }); else if (salto) toast("Salto hecho", "Volver", () => goto_(antes));
}
const guarda = () => { B.pt = now(); save(B); try { localStorage.setItem("pos-" + B.id, JSON.stringify([B.pos, B.far, B.pt])); } catch {} };
document.fonts?.addEventListener?.("loadingdone", () => { if (B) { const g = B.pos; medir(); situa(g); } });
addEventListener("pagehide", () => { if (B) { tick(); save(B, 1); flush(B.id); } });
let antes = 0, last = 0, t0 = 0;
function tick(chars) {
  if (!B || !last) return; const s = (now() - last) / 1000; last = now(); if (s < 1) return; const u = Math.min(s, 150), h = hoy(); D.d[h] = (D.d[h] || 0) + u; B.secs = (B.secs || 0) + u; save(D);
  if (chars > 150 && s > 4 && s < 180) { const v = chars / s * 60; if (v > 250 && v < 4000) { S.cpm = Math.round(S.cpm * .92 + v * .08); save(S); } }
  if (s > 300) t0 = now(); if (S.on.desc && now() - t0 > 30 * 6e4) { t0 = now(); toast("Llevas media hora. Mira algo lejano veinte segundos.", "", 0, 9000); }
}
function pasa(d) {
  tick(d > 0 ? Z - A : 0); hit(); getSelection().removeAllRanges(); const n = K.parts.length;
  if (S.modo === "pag" && pgN + d >= 0 && pgN + d < pgT) { pgN += d; P.scrollLeft = pgN * (W + G); visto(); B.pos = A; guarda(); return; }
  let i = cur + d; while (K.parts[i] && !K.parts[i].h) i += d;
  if (i < 0) return toast("Esta es la primera página."); if (i >= n) { B.st = "fin"; B.far = K.full.length; save(B); return toast("Has terminado el libro. Queda marcado como leído."); }
  if (d > 0 && B.far >= K.cum[cur] + K.parts[cur].t.length - 3) B.far = Math.max(B.far, K.cum[i]);
  pinta(i); if (d > 0) B.pos = K.cum[i]; else B.pos = K.cum[i] + K.parts[i].t.length; situa(B.pos); B.pos = A; guarda();
}
let sct; P.addEventListener("scroll", () => { if (S.modo === "pag") { if (Math.abs(P.scrollLeft - pgN * (W + G)) > 2) P.scrollLeft = pgN * (W + G); return; } clearTimeout(sct); sct = setTimeout(() => { if (B) desliza(); }, 160); });
// Al deslizar todo el texto pasa por la pantalla: si venía de lo leído, sigue siendo leer seguido aunque baje más de una pantalla de golpe
function desliza() { const z = Z, seg = A <= B.far + 3; visto(); if (seg && Z > B.far) B.far = Z; tick(Math.max(0, Z - z)); B.pos = A; guarda(); }
$("sigu").onclick = () => { clearTimeout(sct); desliza(); pasa(1); };
$("ante").onclick = () => { clearTimeout(sct); const i = vecino(-1); tick(); hit(); if (i >= 0) goto_(K.cum[i]); };
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (B) { const g = B.pos; medir(); situa(g); } }, 150); });
const refresca = () => { look(); if (B) { const g = B.pos; medir(); pinta(cur); situa(g); } save(S); };

/* ---------- marcas en el texto ---------- */
const HL = window.CSS?.highlights && window.Highlight; let T = [];
const ents = () => [...K.ents, ...(B.own || []).map(o => ({ ...o, re: new RegExp("(^|[^\\p{L}])" + rx(o.name) + "(?![\\p{L}])", "iu"), notes: [], at: 0, end: 0, own: o }))];
const vis = () => ents().filter(e => e.base || e.end <= B.far);
function marcas() {
  if (!HL) return; const c = K.cum[cur], t = K.parts[cur].t, s = new Highlight, m = new Highlight; T = [];
  for (const h of B.hls) if (h.b > c && h.a < c + t.length) { const r = rng(h.a - c, h.b - c); r && s.add(r); }
  if (S.on.term && S.on.glos) for (const e of ents()) { if (c + t.length < e.at) continue; const g = new RegExp(e.re.source, e.re.flags.replace("g", "") + "g"); g.lastIndex = Math.max(0, e.at === Infinity ? t.length : e.at - c); const x = g.exec(t); if (!x) continue; const a = x.index + (e.own ? x[1].length : 0), b = x.index + x[0].length; if (T.some(q => a < q.b && b > q.a)) continue; const r = rng(a, b); if (r) { m.add(r); T.push({ a, b, e }); } }
  CSS.highlights.set("sub", s); CSS.highlights.set("term", m);
}
const hit = (a, b) => { if (!HL) return; if (a == null) return CSS.highlights.delete("hit"); const r = rng(a - K.cum[cur], b - K.cum[cur]); r && CSS.highlights.set("hit", new Highlight(r)); };

/* ---------- toques ---------- */
let tx0, ty0, tt0, sw = 0;
P.addEventListener("touchstart", e => { const t = e.touches[0]; tx0 = t.clientX; ty0 = t.clientY; tt0 = now(); }, { passive: true });
P.addEventListener("touchend", e => { const t = e.changedTouches[0], dx = t.clientX - tx0, dy = t.clientY - ty0; if (S.modo === "pag" && now() - tt0 < 700 && Math.abs(dx) > 45 && Math.abs(dy) < Math.abs(dx) * .7 && getSelection().isCollapsed) { sw = now(); pasa(dx < 0 ? 1 : -1); } }, { passive: true });
$("read").addEventListener("click", e => {
  if (e.target.closest(".chrome,#selbar,.salto") || now() - sw < 400) return; if (!getSelection().isCollapsed) return getSelection().removeAllRanges();
  if (!$("read").classList.contains("off")) return $("read").classList.add("off");
  const x = e.clientX / innerWidth, r = document.caretRangeFromPoint?.(e.clientX, e.clientY) || (p => p && { startContainer: p.offsetNode, startOffset: p.offset })(document.caretPositionFromPoint?.(e.clientX, e.clientY));
  if (S.modo === "pag" && x < .33) return pasa(-1); // la izquierda siempre va atrás, aunque haya un nombre o un subrayado
  if (e.target.tagName === "IMG" && !e.target.classList.contains("cab") && x > .28 && x < .72) return lamina(e.target.dataset.s);
  if (r && F.contains(r.startContainer) && r.startContainer.nodeType === 3) {
    const o = off(r.startContainer, r.startOffset), near = (a, b) => { const g = rng(a, b); return g && [...g.getClientRects()].some(q => e.clientX > q.left - 5 && e.clientX < q.right + 5 && e.clientY > q.top - 3 && e.clientY < q.bottom + 3); };
    const h = B.hls.find(h => o >= h.a - K.cum[cur] && o <= h.b - K.cum[cur]); if (h && near(Math.max(0, h.a - K.cum[cur]), h.b - K.cum[cur])) return subr(h);
    const m = T.find(m => o >= m.a - 1 && o <= m.b + 1 && near(m.a, m.b)); if (m) return carta(m.e);
  }
  if (S.modo === "pag" && x > .6) pasa(1); else { tick(); $("read").classList.remove("off"); pie(); }
});
addEventListener("keydown", e => { if (!$("sheet").hidden) { if (e.key === "Escape") shut(); return; } if (!B || /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (/ArrowRight|PageDown/.test(e.key) || e.key === " ") { e.preventDefault(); pasa(1); } if (/ArrowLeft|PageUp/.test(e.key)) pasa(-1); if (e.key === "Escape") $("read").classList.toggle("off"); });
let seT, SEL; document.addEventListener("selectionchange", () => { clearTimeout(seT); seT = setTimeout(() => {
  const s = getSelection(); if (!B || s.isCollapsed || !s.rangeCount || !F.contains(s.anchorNode)) { $("selbar").hidden = true; return; }
  const r = s.getRangeAt(0), a = off(r.startContainer, r.startOffset), b = off(r.endContainer, r.endOffset); if (a == null || b == null || b <= a) return; const c = K.cum[cur]; SEL = { a: c + a, b: c + b, t: s.toString().trim() };
  const y = f => () => { const q = SEL; getSelection().removeAllRanges(); $("selbar").hidden = true; f(q); }, corto = SEL.t.length < 45;
  $("selbar").replaceChildren(...[["Subrayar", q => { B.hls.push({ id: uid(), a: q.a, b: q.b, t: q.t.slice(0, 600), n: "" }); save(B); marcas(); }], ["Nota", q => { const h = { id: uid(), a: q.a, b: q.b, t: q.t.slice(0, 600), n: "" }; B.hls.push(h); save(B); marcas(); subr(h); }], corto && S.on.glos && ["Qué es", q => quees(q.t)], S.on.mis && ["Teoría", q => misterios(corto ? q.t + ": " : "")], ["Copiar", q => navigator.clipboard?.writeText(q.t).then(() => toast("Copiado"), () => toast("No se ha podido copiar"))], corto && S.on.glos && ["Al glosario", q => propia(q.t)]].filter(Boolean).map(([t, f]) => el("button", { text: t, onclick: y(f) }))); $("selbar").hidden = false;
}, 300); });

/* ---------- barra ---------- */
const ic = { idx: "M5 7h14M5 12h14M5 17h9", glos: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h4", map: "M9 5L4 7v12l5-2 6 2 5-2V5l-5 2zM9 5v12M15 7v12", pod: "M13 3L6 13h5l-1 8 8-11h-5z", mas: "M5 12h.01M12 12h.01M19 12h.01" };
const nav = () => $("nav").replaceChildren(...[["idx", "Índice", indice], S.on.glos && ["glos", "Glosario", () => glosario()], S.on.map && ["map", "Mapa", () => mapa()], S.on.pod && ["pod", "Poder", poder], ["mas", "Más", mas]].filter(Boolean).map(([k, t, f]) => { const b = el("button", { onclick: () => { tick(); f(); } }); b.innerHTML = `<svg class="i" viewBox="0 0 24 24"${k === "mas" ? ' style="stroke-width:3"' : ""}><path d="${ic[k]}"/></svg>`; b.append(t); return b; }));
$("bBus").onclick = () => buscar(); $("bAa").onclick = letra; $("rg").onchange = e => goto_(e.target.value / 1000 * K.full.length, 1); $("rg").oninput = e => $("rgt").textContent = Math.floor(e.target.value / 10) + " %";
$("bMar").onclick = () => { const i = B.bms.findIndex(m => m.g >= A && m.g < Math.max(Z, A + 1)); if (i >= 0) B.bms.splice(i, 1); else B.bms.push({ g: A, t: K.full.slice(A, A + 90).trim() }); save(B); pie(); toast(i >= 0 ? "Marcador quitado" : "Página marcada"); };
const ir = g => { shut(); $("read").classList.add("off"); goto_(g, 1); };

/* ---------- por dónde vas ---------- */
const enInicio = () => !K.prim || B.far <= K.prim.a + 3;
function porDonde() {
  const fin = (g, m) => { B.ask = 1; B.okFar = 0; B.far = g; K.det = null; shut(); $("read").classList.add("off"); if (m != null) goto_(m); else { visto(1); marcas(); save(B, 1); } toast("Hecho. Solo verás información hasta aquí."); }, dentro = K.prim && A >= K.prim.a + 200;
  sheet("¿Por dónde vas?", [el("p", { text: "El glosario, el mapa y los poderes enseñan solo lo que ya has leído, para no hacerte spoilers. Puedes subir o bajar ese límite cuando quieras." }), el("div", { class: "acts" }, dentro ? btn(`Por esta página (${chOf(A)?.t || "aquí"})`, () => fin(A), "hot") : btn("Empiezo ahora", () => fin((K.prim || K.ch[0]).a, (K.prim || K.ch[0]).a), "hot")), el("p", { class: "grp", text: "O empiezo este capítulo" }), K.ch.filter(h => !K.prim || h.a >= K.prim.a).map(h => row(h.a > A + 3 && S.on.oculta ? oculto(h) : h.t, "", () => fin(h.a, h.a)))], 1);
}
function descuadre() {
  const h = chOf(B.pos);
  sheet("¿Hasta dónde has leído?", [el("p", { text: `Estás en «${h?.t}», al ${Math.floor(100 * B.pos / K.full.length)} %, pero tengo apuntado que has leído hasta el ${Math.floor(100 * B.far / K.full.length)} %. Si no es así, el glosario y el mapa te harían spoilers.` }), el("div", { class: "acts" }, btn("Voy por esta página", () => { B.ask = 1; B.far = A; K.det = null; visto(1); marcas(); save(B, 1); shut(); toast("Corregido. Solo verás información hasta aquí."); }, "hot"), btn("He leído más, estoy releyendo", () => { B.okFar = B.far; save(B); shut(); }))]);
}
const aviso = t => el("div", { class: "aqui" }, el("p", { text: t }), el("div", { class: "acts", style: "margin-bottom:0" }, btn("Decir por dónde voy", porDonde, "hot")));

/* ---------- índice ---------- */
const oculto = h => (h.k ? nomCap(h.k).replace(/^./, c => c.toUpperCase()) : "Sección " + (h.n + 1)), titulo = h => S.on.oculta && h.a > B.far + 3 ? oculto(h) : h.t;
function indice() {
  const c = chOf(A); sheet("Índice", [B.bms.length > 0 && el("p", { class: "grp", text: "Tus marcadores" }), B.bms.sort((a, b) => a.g - b.g).map(m => row(m.t || "Lámina", chOf(m.g)?.t, () => ir(m.g))), B.bms.length > 0 && el("p", { class: "grp", text: "Capítulos" }),
  K.ch.map(h => { const q = K.pack?.caps[h.k]?.split("|"); return row(titulo(h), h.a <= B.far + 3 && q ? `${q[1]} · ${q[2]}` : mins((h.b - h.a) / S.cpm), () => ir(h.a), h === c ? "now" : h.a > B.far + 3 ? "lock" : ""); })], 1);
  $("sb").querySelector(".now")?.scrollIntoView({ block: "center" });
}

/* ---------- glosario ---------- */
const TIP = { persona: "Personas", lugar: "Lugares", mundo: "El mundo", poder: "Poder" }; let gT = "", gQ = "";
const veces = (re, max = 1e9) => { const g = new RegExp(re.source, re.flags.replace("g", "") + "g"), o = []; g.lastIndex = K.ini; for (let m; (m = g.exec(K.full)) && m.index < B.far && o.length < max;) { o.push(m.index); if (!m[0]) g.lastIndex++; } return o; };
function detectados() {
  if (K.det?.far === B.far) return K.det.l; const m = {}, t = K.full.slice(K.ini, B.far); for (const x of t.matchAll(/[\p{Ll},;] (\p{Lu}[\p{Ll}’'-]{2,}(?: \p{Lu}[\p{Ll}’'-]{2,}){0,2})/gu)) m[x[1]] = (m[x[1]] || 0) + 1;
  const kn = ents(), l = Object.entries(m).filter(([n, c]) => c >= 3 && !kn.some(e => e.re.test(n))).sort((a, b) => b[1] - a[1]).slice(0, 80).map(x => x[0]); K.det = { far: B.far, l }; return l;
}
function glosario() {
  const pl = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), L = vis(), box = el("div"), inp = el("input", { class: "in", id: "gq", type: "search", placeholder: "Buscar en el glosario", value: gQ, "aria-label": "Buscar en el glosario" });
  const pint = () => { const q = pl(gQ), l = L.filter(e => (!gT || e.type === gT) && (!q || pl(e.name).includes(q))).sort((a, b) => a.name.localeCompare(b.name, "es")), d = gT && gT !== "persona" && gT !== "lugar" ? [] : detectados().filter(n => !q || pl(n).includes(q));
    box.replaceChildren(el("div", { class: "chips" }, [["", "Todo"], ...Object.entries(TIP)].map(([k, t]) => el("button", { "aria-pressed": gT === k, text: t, onclick: () => { gT = k; pint(); } }))), ...l.map(e => row(e.name, (e.own ? e.own.text : e.notes.filter(n => hecho(n[0])).at(-1)?.[1]) || "", () => carta(e))).map((b, n) => { const f = foto(l[n]); if (f) { b.classList.add("cf"); b.prepend(el("img", { class: "mini lam", src: f, alt: "" })); } return b; }),
    ...(d.length ? [el("p", { class: "grp", text: "Otros nombres que ya han salido" }), el("p", { class: "dim s", text: "Detectados en el texto. Toca uno para ver dónde aparece o ponerle una nota." }), ...d.map(n => row(n, "", () => carta({ name: n, type: "", re: new RegExp("(^|[^\\p{L}])" + rx(n) + "(?![\\p{L}])", "u"), notes: [], det: 1 })))] : []), ...(l.length + d.length ? [] : [el("p", { class: "dim", style: "padding:20px 0", text: "Aún no hay nada. El glosario crece a medida que lees." })])); };
  inp.oninput = () => { gQ = inp.value; pint(); }; pint(); sheet("Glosario", [enInicio() && aviso("Estás al principio, así que solo ves lo básico. Crece con cada capítulo que lees."), inp, box, el("div", { class: "acts" }, btn("Añadir entrada mía", () => propia("")))], 1);
}
const trozo = (g, n, w = 70) => { const a = Math.max(0, g - w), t = K.full.slice(a, Math.min(B.far, g + n + w)).replace(/\s+/g, " "); return (a ? "…" : "") + t + "…"; };
function carta(e) {
  const v = veces(e.re), ns = e.notes.filter(n => hecho(n[0])), rep = e.name;
  const ft = foto(e);
  sheet(e.name, [ft && el("img", { class: "foto lam", src: ft, alt: "Imagen de " + e.name }), e.type && el("p", { class: "dim s", text: TIP[e.type] }), ns.map(([k, t]) => el("div", { class: "nt" }, el("small", { text: k ? "Tras el " + nomCap(k) : "De entrada" }), t)), e.own && el("div", { class: "nt", text: e.own.text }),
  el("div", { class: "acts" }, e.own ? btn("Editar", () => propia(e.name, e.own)) : btn("Añadir nota mía", () => propia(e.name, null, e.type)), btn(K.fotos[e.name] ? "Cambiar imagen" : "Poner imagen", () => ponFoto(e)), K.fotos[e.name] && btn("Quitar imagen", async () => { delete K.fotos[e.name]; await put("f", "p" + B.id, K.fotos).catch(() => {}); carta(e); }), S.on.cla && K.sample && btn("Preguntar a Claude", () => claudia(`¿Quién o qué es ${rep} según lo que he leído?`, rep, 1))),
  el("p", { class: "grp", text: v.length ? `Sale ${v.length} ${v.length === 1 ? "vez" : "veces"} en lo que has leído` : "Todavía no ha salido" }), (v.length > 7 ? [v[0], ...v.slice(-6).reverse()] : v).map((g, i) => row(trozo(g, rep.length), (i ? "" : "Primera vez · ") + (chOf(g)?.t || ""), () => { ir(g); hit(g, g + rep.length); }))]);
}
const foto = e => K.fotos[e.name] || (() => { const [f, tras] = [].concat(K.pack?.fotos?.[e.name] || []), s = f && busca(f); return s && (K.pack.web?.[s] ? !tras || hecho(tras) : laminas().includes(s)) ? img(s) : ""; })();
function ponFoto(e) {
  const i = el("input", { type: "file", accept: "image/*" }); i.onchange = async () => { try { const m = new Image; m.src = await new Promise((ok, no) => { const r = new FileReader; r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(i.files[0]); }); await m.decode(); const k = Math.min(1, 900 / Math.max(m.naturalWidth, m.naturalHeight)), c = el("canvas", { width: Math.round(m.naturalWidth * k), height: Math.round(m.naturalHeight * k) }); c.getContext("2d").drawImage(m, 0, 0, c.width, c.height); K.fotos[e.name] = c.toDataURL("image/jpeg", .85); await put("f", "p" + B.id, K.fotos); carta(e); } catch { toast("No se ha podido usar esa imagen."); } }; i.click();
}
const quees = q => { const e = vis().find(e => e.re.test(q)); e ? carta(e) : carta({ name: q, type: "", re: new RegExp(rx(q), "i"), notes: [] }); };
function propia(n, o, tp) {
  let ty = o?.type || tp || "persona"; const a = el("input", { class: "in", id: "pn", value: n, "aria-label": "Nombre" }), t = el("textarea", { class: "in", id: "pt", placeholder: "Qué quieres recordar", "aria-label": "Nota" }); t.value = o?.text || ""; const ch = el("div", { class: "chips" }), pc = () => ch.replaceChildren(...Object.entries(TIP).map(([k, x]) => el("button", { "aria-pressed": ty === k, text: x, onclick: () => { ty = k; pc(); } }))); pc();
  sheet(o ? "Editar entrada" : "Entrada nueva", [a, ch, t, el("div", { class: "acts" }, btn("Guardar", () => { if (!a.value.trim()) return a.focus(); const v = { name: a.value.trim(), type: ty, text: t.value.trim(), g: A }; o ? Object.assign(o, v) : B.own.push(v); save(B); marcas(); K.det = null; glosario(); }, "hot"), o && btn("Borrar", () => { B.own.splice(B.own.indexOf(o), 1); save(B); marcas(); glosario(); }))]);
}

/* ---------- mapa ---------- */
const busca = n => Object.keys(K.imgs).find(k => k.split("/").pop().startsWith(n + "."));
function visor(ims, pins, onTap) { // zoom con dos dedos, arrastre y doble toque
  const z = el("div", { id: "zm" }), w = el("div"); z.append(w); let s = 1, x = 0, y = 0, mn = .1, nw = 1, nh = 1; const ps = new Map;
  const ap = () => { const r = z.getBoundingClientRect(); s = clamp(s, mn, mn * 9); const W = nw * s, H = nh * s; x = W < r.width ? (r.width - W) / 2 : clamp(x, r.width - W, 0); y = H < r.height ? (r.height - H) / 2 : clamp(y, r.height - H, 0); w.style.transform = `translate(${x}px,${y}px) scale(${s})`; for (const p of w.querySelectorAll(".pin")) p.style.transform = `scale(${1 / s})`; };
  const zo = (k, cx, cy) => { const n = clamp(s * k, mn, mn * 9); x = cx - (cx - x) * n / s; y = cy - (cy - y) * n / s; s = n; ap(); };
  Promise.all(ims.map(src => { const i = el("img", { class: "lam", alt: "" }); i.src = img(src); w.append(i); return i.decode().then(() => i, () => i); })).then(l => { nh = l[0].naturalHeight || 1; nw = 0; for (const i of l) { const a = i.naturalWidth * nh / (i.naturalHeight || 1); i.style.height = nh + "px"; i.style.width = a + "px"; nw += a; } w.style.width = nw + "px"; w.style.height = nh + "px"; const r = z.getBoundingClientRect(); mn = Math.min(r.width / nw, r.height / nh); s = nw > nh ? Math.min(r.height / nh, mn * 2) : r.width / nw; const q = pins.find(p => p.aq); x = q ? r.width / 2 - q.x / 100 * nw * s : 0; y = q ? r.height / 2 - q.y / 100 * nh * s : 0; pon(pins); ap(); });
  const pon = l => { w.querySelectorAll(".pin").forEach(p => p.remove()); for (const p of l) w.append(el("div", { class: "pin" + (p.aq ? " aq" : "") + (p.x < 9 ? " iz" : p.x > 91 ? " de" : "") + (p.y < 10 ? " ab" : ""), style: `left:${p.x}%;top:${p.y}%` }, el("i"), el("em", { text: p.t }))); };
  let d0, mv, lt = 0; z.onpointerdown = e => { z.setPointerCapture(e.pointerId); ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) mv = 0; d0 = 0; };
  z.onpointermove = e => { const p = ps.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; mv += Math.abs(dx) + Math.abs(dy); const r = z.getBoundingClientRect(); if (ps.size === 2) { const [a, b] = [...ps.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) zo(d / d0, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); d0 = d; } else { x += dx; y += dy; ap(); } };
  z.onpointerup = z.onpointercancel = e => { ps.delete(e.pointerId); d0 = 0; if (e.type === "pointerup" && mv < 8 && !ps.size) { const r = z.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top; if (onTap?.((cx - x) / s / nw * 100, (cy - y) / s / nh * 100)) return; if (now() - lt < 320) zo(s > mn * 2.6 ? .01 : 2.4, cx, cy); lt = now(); } };
  z.onwheel = e => { e.preventDefault(); const r = z.getBoundingClientRect(); zo(e.deltaY < 0 ? 1.2 : .83, e.clientX - r.left, e.clientY - r.top); }; z.pon = l => { pon(l); ap(); }; return z;
}
let mSel = 0;
// cada lámina con su sitio exacto en el texto (el texto de p.h antes de la imagen mide lo mismo que en p.t), para no enseñarla antes de llegar a ella
const laminas = () => { K.lp ||= K.parts.flatMap((p, i) => [...p.h.matchAll(/<img (class="cab" )?data-s="([^"]*)"/g)].filter(m => !m[1] && K.imgs[m[2]]?.b.byteLength > 25000).map(m => [m[2], K.cum[i] + p.h.slice(0, m.index).replace(/<[^>]*>/g, "").replace(/&(?:amp|lt|gt|quot);/g, "x").length])); const o = []; for (const [s, g] of K.lp) if (g <= B.far + 3 && !o.includes(s)) o.push(s); return o; };
const lamina = s => sheet("Lámina", [Object.assign(visor([s], []), { style: "height:calc(100% - 70px)" }), el("div", { class: "acts" }, btn((B.mapas ||= []).includes(s) ? "Quitar de mis mapas" : "Usar como mapa", () => { const i = B.mapas.indexOf(s); i < 0 ? B.mapas.push(s) : B.mapas.splice(i, 1); save(B); lamina(s); }))], 1);
function mapa(ponn) {
  const pk = K.pack, vs = laminas(), M = [...(pk?.mapas || []).map(m => ({ ...m, im: m.im.map(busca) })).filter(m => m.im.every(s => s && (m.libre || vs.includes(s) || m.tras && hecho(m.tras)))), ...(B.mapas || []).filter(s => K.imgs[s]).map((s, i) => ({ t: "Mapa mío " + (i + 1), im: [s] }))], h = chOf(A), q = pk?.caps[h?.k]?.split("|"), out = [];
  if (enInicio()) out.push(aviso("Estás al principio. Aquí irán apareciendo los lugares y los personajes que sigues."));
  if (q && A <= B.far) out.push(el("div", { class: "aqui" }, el("small", { class: "dim", text: h.t }), el("b", { text: q[2] }), el("span", { text: "Sigues a " + q[1] })));
  mSel = clamp(mSel, 0, Math.max(0, M.length - 1)); const m = M[mSel];
  if (m) {
    const seen = {}; if (m.pins) for (const c of K.ch) if (c.a <= B.far) { const k = pk.caps[c.k]?.split("|")[3]; if (k) seen[k] = 1; }
    if (m.pins) for (const [k, p] of Object.entries(m.pins)) if (p[3] && vis().some(e => e.name === p[3])) seen[k] = 1; // lugares que solo se nombran
    const lp = () => [...Object.keys(seen).filter(k => m.pins[k]).map(k => ({ t: m.pins[k][0], x: m.pins[k][1], y: m.pins[k][2], aq: q?.[3] === k })), ...(B.pins || []).filter(p => p.m === m.im[0]).map(p => ({ t: p.t, x: p.x, y: p.y }))].sort((a, b) => !!a.aq - !!b.aq);
    if (M.length > 1) out.push(el("div", { class: "chips" }, M.map((x, i) => el("button", { "aria-pressed": i === mSel, text: x.t, onclick: () => { mSel = i; mapa(); } }))));
    out.push(visor(m.im, lp(), (x, y) => { if (!ponn) return false; const t = ponn; (B.pins ||= []).push({ m: m.im[0], t, x, y }); save(B); mapa(); return true; }));
    const mine = (B.pins || []).filter(p => p.m === m.im[0]);
    if (ponn) out.push(el("p", { class: "aqui", text: `Toca el punto del mapa donde va «${ponn}».` })); else { const i = el("input", { class: "in", id: "pi", placeholder: "Nombre de una chincheta", "aria-label": "Nombre de la chincheta", style: "flex:1 1 160px;width:auto" }); out.push(el("div", { class: "acts" }, i, btn("Ponerla", () => i.value.trim() ? mapa(i.value.trim()) : i.focus()))); }
    if (mine.length) out.push(...mine.map(p => row(p.t, "Toca para quitar esta chincheta", () => { B.pins.splice(B.pins.indexOf(p), 1); save(B); mapa(); })));
  } else out.push(el("p", { class: "dim", text: "Este libro todavía no tiene mapa. Abre una lámina de las de abajo y elige «Usar como mapa»." }));
  if (pk) { const hi = {}; for (const c of K.ch) if (c.a <= B.far) { const r = pk.caps[c.k]?.split("|"); if (r) (hi[r[0]] ||= []).push([c, r]); }
    if (Object.keys(hi).length) out.push(el("p", { class: "grp", text: "Los hilos de la historia" }), ...Object.entries(pk.hilos).filter(([k]) => hi[k]).map(([k, [n, c]]) => { const l = hi[k], [u, r] = l.at(-1); return row(el("span", { style: "color:" + c, text: n }), `Última vez: ${u.t} · ${r[2]}`, () => sheet(n, l.map(([c, r]) => row(c.t, `${r[1]} · ${r[2]}`, () => ir(c.a))))); })); }
  if (vs.length) out.push(el("p", { class: "grp", text: "Láminas que ya has visto" }), el("div", { class: "lams" }, vs.map(s => { const i = el("img", { class: "lam", loading: "lazy", alt: "Lámina del libro" }); i.src = img(s); return el("button", { onclick: () => lamina(s) }, i); })));
  sheet("Mapa", out, 1);
}

/* ---------- poder ---------- */
function poder() {
  const out = [], pel = l => el("div", {}, l.map(([n, t]) => el("div", { class: "pel" }, el("i"), el("p", {}, n, el("small", { text: t })))));
  for (const [t, l] of K.pack?.poder || []) { const v = l.filter(x => hecho(x[0])); if (v.length) out.push(el("p", { class: "grp", style: "margin-bottom:10px", text: t }), pel(v.map(x => [x[1], x[2]]))); }
  const mio = (B.own || []).filter(o => o.type === "poder"); if (mio.length) out.push(el("p", { class: "grp", style: "margin-bottom:10px", text: "Tus anotaciones" }), pel(mio.map(o => [o.name, o.text])));
  if (!out.length) { const b = vis().filter(e => e.type === "poder" && !e.own); if (b.length) out.push(el("p", { class: "grp", style: "margin-bottom:10px", text: "Para empezar" }), pel(b.map(e => [e.name, e.notes[0][1]]))); }
  if (enInicio()) out.unshift(aviso("Los niveles y técnicas se abren al terminar los capítulos donde salen. Los primeros, tras el prólogo."));
  if (!out.length) out.push(el("p", { class: "dim", text: "Aquí irán los rangos, técnicas y niveles. Añade el primero cuando salga en el libro." }));
  B.rk ||= []; const rk = el("div"), pin = () => rk.replaceChildren(...B.rk.map((n, i) => el("div", { class: "rk" }, el("b", { text: i + 1 }), el("span", { text: n }), ...[["↑", -1], ["↓", 1]].map(([s, d]) => el("button", { text: s, "aria-label": (d < 0 ? "Subir a " : "Bajar a ") + n, onclick: () => { const j = i + d; if (j < 0 || j >= B.rk.length) return; [B.rk[i], B.rk[j]] = [B.rk[j], B.rk[i]]; save(B); pin(); } })), el("button", { text: "×", "aria-label": "Quitar a " + n, onclick: () => { B.rk.splice(i, 1); save(B); pin(); } })))); pin();
  const i = el("input", { class: "in", id: "rk", placeholder: "Añadir personaje", "aria-label": "Añadir personaje", style: "flex:1 1 160px;width:auto", list: "ppl" }), add = () => { const v = i.value.trim(); if (v && !B.rk.includes(v)) { B.rk.push(v); save(B); pin(); } i.value = ""; }; i.onkeydown = e => e.key === "Enter" && add();
  sheet("Niveles de poder", [out, el("div", { class: "acts" }, btn("Añadir nivel o técnica", () => propia("", null, "poder"))), el("p", { class: "grp", text: "Tu clasificación" }), el("p", { class: "dim s", text: "Quién ganaría a quién, según tú y hasta donde has leído." }), rk, el("div", { class: "acts" }, i, btn("Añadir", add)), el("datalist", { id: "ppl" }, vis().filter(e => e.type === "persona").map(e => el("option", { value: e.name })))], 1);
}

/* ---------- más ---------- */
const mas = () => sheet("Más", [K.sample && S.on.cla && row("Preguntar a Claude", "Resumen o dudas, solo con lo que llevas leído", () => claudia()), row("Decir por dónde voy", `Ahora: leído hasta el ${pct(B)} %. Súbelo o bájalo`, porDonde), row("¿Dónde iba?", "Repaso rápido para retomar el libro", repaso), row("Subrayados y notas", B.hls.length ? B.hls.length + " guardados" : "Mantén pulsado un texto para subrayar", subrayados), S.on.mis && row("Teorías y misterios", "Apunta una pista y comprueba después si acertaste", () => misterios()), row("Cambiar nombres", "Muestra un nombre por otro más corto", nombres), S.on.est && row("Estadísticas", "Tiempo, ritmo y cuánto queda", stats), row("Funciones", "Quita o pon lo que quieras ver", funciones)]);
function repaso() {
  const h = chOf(B.far), i = K.ch.indexOf(h), pk = K.pack, L = K.ch.slice(Math.max(0, i - 4), i + 1).reverse(), g = Math.max(K.cum[loc(Math.max(0, B.far - 1))], B.far - 900);
  sheet("¿Dónde iba?", [el("p", { class: "grp", text: "Últimos capítulos" }), L.map(c => { const q = pk?.caps[c.k]?.split("|"); return row(c.t, q ? `${q[1]} · ${q[2]}` : "", () => ir(c.a)); }), el("p", { class: "grp", text: "Lo último que leíste" }), el("p", { style: "font-family:Literata,serif", text: "…" + K.full.slice(g, B.far).replace(/^\S*\s/, "").trim() }), el("div", { class: "acts" }, btn("Seguir leyendo", () => { shut(); goto_(Math.max(0, B.pos)); }, "hot"), K.sample && S.on.cla && btn("Resumen con Claude", () => claudia("Hazme un resumen breve de lo último que he leído para retomar la historia.", "", 1)))]);
}
const subr = h => { const t = el("textarea", { class: "in", id: "sn", placeholder: "Tu nota", "aria-label": "Tu nota" }); t.value = h.n || ""; t.oninput = () => { h.n = t.value; save(B); }; sheet("Subrayado", [el("p", { style: "font-family:Literata,serif;margin-bottom:12px", text: h.t }), t, el("div", { class: "acts" }, btn("Listo", shut, "hot"), btn("Ir al texto", () => ir(h.a)), btn("Borrar", () => { B.hls = B.hls.filter(x => x !== h); save(B); marcas(); shut(); }))]); };
function subrayados() {
  const l = [...B.hls].sort((a, b) => a.a - b.a), md = () => `# ${B.title}\n\n` + l.map(h => `> ${h.t}\n${h.n ? "\n" + h.n + "\n" : ""}\n(${chOf(h.a)?.t || ""})`).join("\n\n") + (B.mys.length ? "\n\n## Teorías\n" + B.mys.map(m => `- ${m.t} (${ST[m.st]})`).join("\n") : "");
  sheet("Subrayados y notas", l.length ? [el("div", { class: "acts" }, btn("Copiar todo", () => navigator.clipboard?.writeText(md()).then(() => toast("Copiado"), () => toast("No se ha podido copiar")))), l.map(h => row(h.t, (h.n ? h.n + " · " : "") + (chOf(h.a)?.t || ""), () => subr(h)))] : [el("p", { class: "dim", text: "Mantén pulsada una palabra, ajusta la selección y elige Subrayar o Nota." })], 1);
}
const ST = { ab: "abierta", si: "acertada", no: "fallada" };
function misterios(pre = "") {
  const t = el("textarea", { class: "in", id: "mt", placeholder: "¿Qué crees que está pasando?", "aria-label": "Tu teoría" }); t.value = pre; const n = k => B.mys.filter(m => m.st === k).length;
  sheet("Teorías y misterios", [t, el("div", { class: "acts" }, btn("Apuntar", () => { if (!t.value.trim()) return t.focus(); B.mys.unshift({ t: t.value.trim(), st: "ab", g: A }); save(B); misterios(); }, "hot")), B.mys.length > 0 && el("p", { class: "dim s", text: `Abiertas: ${n("ab")} · Acertadas: ${n("si")} · Falladas: ${n("no")}` }),
  B.mys.map(m => el("div", { class: "nt" }, m.t, el("small", { text: "Apuntada en " + (chOf(m.g)?.t || "el inicio") }), el("div", { class: "chips" }, Object.entries({ ab: "Abierta", si: "Acerté", no: "Fallé" }).map(([k, x]) => el("button", { "aria-pressed": m.st === k, text: x, onclick: () => { m.st = k; save(B); misterios(); } })), el("button", { text: "Borrar", onclick: () => { B.mys.splice(B.mys.indexOf(m), 1); save(B); misterios(); } }))))], 1); if (pre) t.focus();
}
function nombres() {
  const a = el("input", { class: "in", id: "na", placeholder: "En el libro pone", "aria-label": "En el libro pone" }), b = el("input", { class: "in", id: "nb", placeholder: "Quiero ver", "aria-label": "Quiero ver", style: "margin-top:8px" }), re = () => { save(B); refresca(); nombres(); }; B.rep ||= [];
  sheet("Cambiar nombres", [el("p", { class: "dim s", style: "margin-bottom:12px", text: "Por ejemplo, «Gu Yue Fang Yuan» por «Fang Yuan». Solo cambia lo que ves en este libro; el archivo queda igual." }), a, b, el("div", { class: "acts" }, btn("Aplicar", () => { if (!a.value.trim()) return a.focus(); B.rep.push([a.value.trim(), b.value.trim()]); B.rep.sort((x, y) => y[0].length - x[0].length); re(); }, "hot")), B.rep.map((r, i) => row(`${r[0]} → ${r[1] || "(nada)"}`, "Toca para quitarlo", () => { B.rep.splice(i, 1); re(); }))]);
}
function stats() {
  const ds = Object.entries(D.d).filter(d => d[1] > 60), h = chOf(A); let r = 0; for (const d = new Date;; d.setDate(d.getDate() - 1)) { if ((D.d[hoy(d)] || 0) > 60) r++; else if (hoy(d) !== hoy()) break; }
  const c = (v, t) => el("div", {}, el("b", { text: v }), el("span", { text: t }));
  sheet("Estadísticas", [el("div", { class: "stat" }, c(mins((D.d[hoy()] || 0) / 60), "hoy"), c(mins((B.secs || 0) / 60), "con este libro"), c(r + (r === 1 ? " día" : " días"), "de racha"), c(Math.round(S.cpm / 5.9) + "", "palabras por minuto"), c(mins(Math.max(0, h ? h.z - Z : 0) / S.cpm), "para acabar el capítulo"), c(mins((K.full.length - A) / S.cpm), "para acabar el libro")), el("p", { class: "dim s", text: `Has leído ${pct(B)} % del libro y ${ds.length} ${ds.length === 1 ? "día" : "días"} en total. El ritmo se ajusta solo según pasas páginas.` })]);
}
function buscar() {
  let todo = false; const nz = s => s.toLowerCase().replace(/[áàä]/g, "a").replace(/[éèë]/g, "e").replace(/[íìï]/g, "i").replace(/[óòö]/g, "o").replace(/[úùü]/g, "u"), i = el("input", { class: "in", id: "bq", type: "search", placeholder: "Palabra o frase", "aria-label": "Buscar en el libro" }), r = el("div"), c = el("div", { class: "chips" }); K.nz ||= nz(K.full); let d;
  const go = () => { c.replaceChildren(...[[false, "Solo lo leído"], [true, "Todo el libro"]].map(([v, t]) => el("button", { "aria-pressed": todo === v, text: t, onclick: () => { todo = v; go(); } }))); const q = nz(i.value.trim()); if (q.length < 2) return r.replaceChildren(); const o = [], fin = todo ? K.nz.length : B.far; let n = 0, sin = 0; for (let k = K.nz.indexOf(q); k >= 0 && k + q.length <= fin; k = K.nz.indexOf(q, k + q.length)) { if (k + q.length > B.far) sin++; if (n++ < 60) o.push(k); }
    // lo no leído sale sin texto: solo en qué capítulo está (con su título oculto si toca)
    r.replaceChildren(el("p", { class: "dim s", text: n ? `${n} ${n === 1 ? "resultado" : "resultados"}${sin ? ` (${sin} sin leer)` : ""}${n > 60 ? ", se muestran 60" : ""}` : "Sin resultados" }), ...o.map(k => { const a = Math.max(0, k - 50), t = K.full, z = k + q.length, va = () => { ir(k); hit(k, z); }; if (z > B.far) return row("Más adelante, sin leer", chOf(k) ? titulo(chOf(k)) : "", va, "lock"); const b = row("", chOf(k) ? titulo(chOf(k)) : "", va); b.prepend("…" + t.slice(a, k), el("mark", { text: t.slice(k, z) }), t.slice(z, Math.min(z + 60, B.far)) + "…"); return b; })); };
  i.oninput = () => { clearTimeout(d); d = setTimeout(go, 200); }; go(); sheet("Buscar", [i, c, r], 1); i.focus();
}

/* ---------- Claude, solo con lo leído ---------- */
let ac; const SYS = "Ayudas a un lector con una novela. Usa SOLO los fragmentos que te paso, que son lo que ya ha leído. No uses nada que sepas del libro por tu cuenta ni insinúes que algo cambiará: sería destriparle la historia. Si la respuesta no está en los fragmentos, dilo. Responde en español, con tus palabras y sin citar frases largas, en texto plano sin markdown, 150 palabras como mucho.";
function contexto(q, tema) {
  const f = K.full.slice(K.ini, B.far); if (!q || /resum/i.test(q) && !tema) return f.slice(-45000);
  const ws = tema ? [tema] : (q.match(/\p{L}{4,}/gu) || []).filter(w => /^\p{Lu}/u.test(w) || w.length > 5), o = []; for (const w of ws.slice(0, 5)) { const g = new RegExp(rx(w), "gi"), l = [...f.matchAll(g)].map(m => m.index); const st = Math.max(1, l.length / 22); for (let i = 0; i < l.length; i += st) o.push(l[Math.floor(i)]); }
  o.sort((a, b) => a - b); let e = -1, s = ""; for (const k of o) { const a = Math.max(k - 350, e), b = k + 450; if (b <= e) continue; s += (a > e ? "\n[…]\n" : "") + f.slice(a, b); e = b; } return s.slice(0, 45000) + "\n\n[LO MÁS RECIENTE]\n" + f.slice(-9000);
}
function claudia(q = "", tema = "", ya) {
  const i = el("textarea", { class: "in", id: "cq", placeholder: "¿Qué quieres aclarar?", "aria-label": "Tu pregunta" }), o = el("div", { class: "cla", hidden: true }); i.value = q;
  const go = async () => { if (!i.value.trim()) return i.focus(); ac?.abort(); ac = new AbortController; o.hidden = false; o.textContent = "Leyendo tus capítulos…"; try { const r = await K.sample([{ role: "user", content: `${SYS}\n\nLibro: ${B.title}\n\nFRAGMENTOS LEÍDOS:\n${contexto(i.value, tema)}\n\nPREGUNTA: ${i.value}` }], { signal: ac.signal, onText: ({ text }) => o.textContent = text }); o.textContent = r.text; } catch (e) { o.textContent = e?.code === "rate_limited" ? "Has llegado al límite por ahora. Prueba más tarde." : e?.code === "not_granted" ? "No has dado permiso para usar Claude en esta página." : "No ha habido respuesta. Prueba otra vez."; } };
  sheet("Preguntar a Claude", [el("div", { class: "chips" }, [["Resumen para retomar", "Hazme un resumen breve de lo último que he leído para retomar la historia."], ["Quién es quién", "¿Quiénes son los personajes de los últimos capítulos y qué relación tienen?"], ["Misterios abiertos", "Haz un resumen de las preguntas que la historia ha dejado abiertas hasta ahora."]].map(([t, x]) => el("button", { text: t, onclick: () => { i.value = x; tema = ""; go(); } }))), i, el("div", { class: "acts" }, btn("Preguntar", () => { if (i.value !== q) tema = ""; go(); }, "hot")), el("p", { class: "dim s", text: "Solo recibe texto que ya has leído. Puede equivocarse, y cada pregunta gasta de tu uso de Claude." }), o], 1); if (ya) go();
}

/* ---------- aspecto y funciones ---------- */
function letra() {
  const ch = (k, l) => el("div", { class: "chips" }, l.map(([v, t]) => el("button", { "aria-pressed": S[k] === v, text: t, onclick: () => { S[k] = v; refresca(); letra(); } }))), sl = (k, t, a, b, st, u = "") => { const o = el("b", { text: S[k] + u }), i = el("input", { type: "range", id: "r" + k, min: a, max: b, step: st, "aria-label": t }); i.value = S[k]; i.oninput = () => { S[k] = +i.value; o.textContent = S[k] + u; look(); }; i.onchange = refresca; return el("div", { class: "fld" }, el("span", { text: t }), i, o); };
  const y = $("sb").scrollTop; sheet("Letra y luz", [ch("tema", [["noche", "Noche"], ["negro", "Negro"], ["pizarra", "Pizarra"], ["sepia", "Sepia"]]), sl("fs", "Tamaño", 14, 34, 1), sl("dim", "Atenuar", 0, 65, 5, "%"), sl("warm", "Calidez", 0, 100, 5, "%"), sl("lh", "Interlínea", 1.3, 2.2, .1), sl("mg", "Márgenes", 12, 60, 2), ch("ff", [["lit", "Literata"], ["atk", "Muy legible"], ["geo", "Georgia"], ["sis", "Del móvil"]]), ch("modo", [["pag", "Por páginas"], ["des", "Deslizar"]]), ch("just", [[true, "Justificado"], [false, "A la izquierda"]]), ch("lam", [["suave", "Láminas suaves"], ["inv", "Láminas en negativo"]])]); $("sb").scrollTop = y;
}
const FN = [["glos", "Glosario", "Personas, lugares y términos que ya han salido"], ["term", "Términos tocables", "Subraya con puntos los nombres del glosario"], ["map", "Mapa", "Mapas, chinchetas e hilos de la historia"], ["pod", "Niveles de poder", "Sistemas de poder y tu clasificación"], ["mis", "Teorías y misterios", "Cuaderno de pistas"], ["est", "Estadísticas", "Tiempo de lectura, racha y ritmo"], ["cla", "Preguntar a Claude", "Resúmenes y dudas sobre lo leído"], ["oculta", "Ocultar títulos futuros", "El índice no enseña los nombres de capítulos sin leer"], ["pie", "Pie de página", "Capítulo, por dónde vas, minutos que quedan y porcentaje"], ["desc", "Aviso de descanso", "Cada media hora, para la vista"]];
const funciones = () => sheet("Funciones", FN.map(([k, t, s]) => el("button", { class: "tog", role: "switch", "aria-checked": S.on[k], onclick: e => { S.on[k] = !S.on[k]; e.currentTarget.setAttribute("aria-checked", S.on[k]); save(S); nav(); pie(); marcas(); } }, el("span", {}, t, el("small", { text: s })), el("i"))));

/* ---------- copia de seguridad (avance, notas, ajustes e imágenes propias; nunca los libros) ---------- */
async function exportar() {
  const o = { app: "mi-lector", v: 1, fecha: hoy(), S, D, libros: Object.values(LB).filter(b => !b.del), fotos: {} }; for (const b of o.libros) { const f = await get("f", "p" + b.id); if (f) o.fotos[b.id] = f; }
  const n = `mi-lector-copia-${hoy()}.json`, f = new File([JSON.stringify(o)], n, { type: "application/json" });
  const hecha = () => { S.copia = hoy(); save(S); };
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return hecha(); } catch (e) { if (e.name === "AbortError") return; } }
  const a = el("a", { href: URL.createObjectURL(f), download: n }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); hecha(); toast("Copia guardada en Descargas");
}
function importar() {
  const i = el("input", { type: "file", accept: ".json,application/json" }); i.onchange = async () => {
    try {
      const o = JSON.parse(await i.files[0].text()); if (o.app !== "mi-lector") throw 0; let n = 0;
      for (const b of o.libros) { if (LB[b.id] && !LB[b.id].del && LB[b.id].up >= b.up) continue; LB[b.id] = b; await put("k", b.id, b); try { localStorage.removeItem("pos-" + b.id); } catch {} n++; }
      for (const [id, f] of Object.entries(o.fotos || {})) await put("f", "p" + id, { ...f, ...await get("f", "p" + id) });
      for (const [d, x] of Object.entries(o.D?.d || {})) D.d[d] = Math.max(D.d[d] || 0, x); save(D); if (o.S && o.S.up > S.up) { S = { ...DEF, ...o.S, on: { ...DEF.on, ...o.S.on } }; save(S); look(); }
      lib(); toast(n ? `Recuperado: ${n} ${n === 1 ? "libro" : "libros"}. Vuelve a cargar los EPUB que falten.` : "Ya tenías todo al día.", "", 0, 7000);
    } catch { toast("Ese archivo no es una copia de Mi lector."); } }; i.click();
}
if (!window.claude) $("pielib").append(btn("Guardar copia", exportar), btn("Recuperar copia", importar));
if (!window.claude && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// una semana sin copia y con algo que perder: lo recuerda al abrir. Sin copia previa, cuenta desde el primer día que se usa
// (esa fecha va en localStorage y no en S, para que recuperar una copia en un móvil nuevo siga trayendo los ajustes)
function recuerdaCopia() {
  if (window.claude) return; let d = S.copia; try { d ||= localStorage.getItem("copia-desde") || (localStorage.setItem("copia-desde", hoy()), hoy()); } catch { return; }
  if ((new Date(hoy()) - new Date(d)) / 864e5 >= 7 && Object.values(LB).some(b => !b.del && (b.far || b.hls?.length))) toast("Hace más de una semana que no guardas una copia de tu avance y tus notas.", "Guardar copia", exportar);
}

/* ---------- arranque ---------- */
let smp = null;
const start = async d => {
  look(); try { for (const o of await tx("k", "readonly", s => s.getAll()) || []) if (o.id === "ajustes") S = { ...DEF, ...o, on: { ...DEF.on, ...o.on } }; else if (o.id === "dias") D = o; else LB[o.id] = o; } catch {}
  if (!S.des1) { S.des1 = 1; S.modo = "des"; if (S.up) save(S); } // desde lector-5 se lee deslizando; se cambia una sola vez y luego manda lo que elija el usuario
  for (const b of Object.values(LB)) try { const l = JSON.parse(localStorage.getItem("pos-" + b.id)); if (l && l[2] > (b.pt || b.up)) [b.pos, b.far, b.pt] = l; } catch {}
  look(); lib(); if (d?.b && LB[d.b]) await abrir(d.b); else recuerdaCopia(); sync(); try { smp = await window.claude?.use?.("sample") || null; if (K) K.sample = smp; } catch {}
};

window.claude?.hot?.snapshot?.(() => ({ b: B?.id || "" })); window.claude?.hot?.ready ? claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
