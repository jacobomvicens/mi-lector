// Convierte un EPUB o un TXT en { title, author, series, cover, parts:[{h,t}], toc:[{t,i}], imgs:{ruta:{m:tipo,b:bytes}} }
{
const BLOCK = new Set("P DIV H1 H2 H3 H4 H5 H6 LI BLOCKQUOTE TD TH DT DD PRE FIGCAPTION SECTION ARTICLE HEADER FOOTER ASIDE FIGURE".split(" "));
const KEEP = { P: "p", DIV: "div", SECTION: "div", ARTICLE: "div", HEADER: "div", FOOTER: "div", ASIDE: "div", FIGURE: "div", FIGCAPTION: "p", PRE: "p", DT: "p", DD: "p", H1: "h1", H2: "h2", H3: "h3", H4: "h4", H5: "h5", H6: "h6", I: "i", EM: "i", CITE: "i", B: "b", STRONG: "b", U: "u", S: "s", DEL: "s", SUP: "sup", SUB: "sub", SMALL: "small", BLOCKQUOTE: "blockquote", UL: "ul", OL: "ol", LI: "li", TABLE: "table", TBODY: "tbody", THEAD: "thead", TR: "tr", TD: "td", TH: "th", SPAN: "span", HR: "hr", BR: "br" };
const SKIP = new Set("SCRIPT STYLE HEAD TITLE IFRAME OBJECT EMBED FORM INPUT BUTTON AUDIO VIDEO TEMPLATE LINK META".split(" "));
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const join = (base, href) => { const o = []; for (const p of (base + href).split("/")) p === ".." ? o.pop() : p !== "." && p && o.push(p); return o.join("/"); };
const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
const xml = s => new DOMParser().parseFromString(s, "application/xml");
const all = (d, n) => [...d.getElementsByTagNameNS("*", n)];
const page = s => { let d = new DOMParser().parseFromString(s, "application/xhtml+xml"); if (d.getElementsByTagName("parsererror").length || !d.body) d = new DOMParser().parseFromString(s, "text/html"); return d; };

function classes(css) { // de cada clase del libro solo interesa si centra, separa, etc.
  const m = {};
  for (const r of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const d = r[2].toLowerCase(); let f = "";
    if (/text-align:\s*center/.test(d)) f += "c"; if (/text-align:\s*right/.test(d)) f += "r"; if (/font-style:\s*italic/.test(d)) f += "i";
    if (/font-weight:\s*(bold|[6-9]00)/.test(d)) f += "b"; if (/text-indent:\s*0/.test(d)) f += "n";
    if (/(margin|padding)-top:\s*(1\.[5-9]|[2-9]|\d\d)[\d.]*(em|%|px)/.test(d)) f += "g"; if (/margin:\s*0?\S*\s+1\d%/.test(d)) f += "q";
    if (f) for (const s of r[1].split(",")) { const c = s.trim().match(/^[a-z0-9]*\.([\w-]+)$/i); if (c) m[c[1]] = (m[c[1]] || "") + f; }
  }
  return m;
}
function clean(body, dir, cls, imgs) {
  let t = "";
  const go = (n, blk) => {
    if (n.nodeType === 3) {
      let s = n.data.replace(/\s+/g, " ");
      if (s === " " && (blk === "box" || !t || /\s$/.test(t))) return "";
      t += s; return esc(s);
    }
    if (n.nodeType !== 1) return "";
    const T = (n.localName || "").toUpperCase();
    if (SKIP.has(T)) return "";
    if (T === "IMG" || T === "IMAGE") {
      const src = n.getAttribute("src") || n.getAttribute("href") || n.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      if (!src || /^(https?|data):/.test(src)) return "";
      const p = join(dir, dec(src)); imgs.add(p); return `<img data-s="${esc(p)}" alt="">`;
    }
    if (T === "BR") { t += " "; return "<br> "; } if (T === "HR") return "<hr>";
    const box = BLOCK.has(T) && ![...n.childNodes].some(c => c.nodeType === 3 && c.data.trim());
    let h = "";
    const a0 = t.length; for (const c of n.childNodes) h += go(c, box ? "box" : "txt");
    const tag = KEEP[T];
    if (/^H\d$/.test(T) && t.length === a0 && n.getAttribute("title")) { const s = n.getAttribute("title").trim(); t += s; h = h.replace("<img ", '<img class="cab" ') + `<span>${esc(s)}</span>`; }
    if (BLOCK.has(T) && t.length > a0 && !/\s$/.test(t)) { t += " "; h += " "; }
    if (!tag) return h;
    if (!h && T !== "TD") return T === "P" ? '<p class="x-g"></p>' : "";
    const f = [...new Set((n.getAttribute("class") || "").split(/\s+/).flatMap(c => [...(cls[c] || "")]))].map(x => "x-" + x).join(" ");
    return `<${tag}${f ? ` class="${f}"` : ""}>${h}</${tag}>`;
  };
  let h = ""; for (const c of body.childNodes) h += go(c, "box");
  return { h, t };
}
async function epub(file, prog) {
  if (!window.JSZip) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/jszip.min.js"; s.onload = ok; s.onerror = () => no(Error("No se ha podido cargar el descompresor. Comprueba la conexión.")); document.head.append(s); });
  let z; try { z = await JSZip.loadAsync(file); } catch { throw Error("El archivo no es un EPUB válido o está dañado."); }
  const rd = p => (z.file(p) || z.file(dec(p)))?.async("string");
  const enc = await rd("META-INF/encryption.xml");
  if (enc && all(xml(enc), "EncryptionMethod").some(e => !/obfuscation|RC/i.test(e.getAttribute("Algorithm")))) throw Error("Este EPUB lleva protección DRM y no se puede abrir aquí.");
  const c = await rd("META-INF/container.xml"); if (!c) throw Error("Al EPUB le falta su índice interno.");
  const op = all(xml(c), "rootfile")[0].getAttribute("full-path"), dir = op.replace(/[^/]*$/, ""), o = xml(await rd(op));
  const mt = n => all(o, n)[0]?.textContent.trim() || "", meta = n => all(o, "meta").find(m => m.getAttribute("name") === n)?.getAttribute("content") || "";
  const man = {}; for (const i of all(o, "item")) man[i.getAttribute("id")] = { p: join(dir, dec(i.getAttribute("href"))), m: i.getAttribute("media-type") || "", x: i.getAttribute("properties") || "" };
  const L = Object.values(man), spine = all(o, "itemref").map(r => man[r.getAttribute("idref")]).filter(Boolean);
  let css = ""; for (const s of L.filter(i => /css/.test(i.m))) css += await rd(s.p) || "";
  const cls = classes(css), set = new Set, parts = [], at = {};
  for (let k = 0; k < spine.length; k++) {
    const s = await rd(spine[k].p); at[spine[k].p] = k;
    parts.push(s ? clean(page(s).body, spine[k].p.replace(/[^/]*$/, ""), cls, set) : { h: "", t: "" });
    if (k % 6 === 0) { prog(.05 + .75 * k / spine.length); await new Promise(r => setTimeout(r)); }
  }
  const toc = [], ncx = L.find(i => /ncx/.test(i.m)), nav = L.find(i => /\bnav\b/.test(i.x));
  const push = (t, src, d) => { const i = at[join(d, dec(src.split("#")[0]))]; t = t.trim().replace(/\s+/g, " "); if (i != null && t && !toc.some(x => x.i === i)) toc.push({ t, i }); };
  if (ncx) for (const p of all(xml(await rd(ncx.p)), "navPoint")) push(all(p, "text")[0]?.textContent || "", all(p, "content")[0]?.getAttribute("src") || "", ncx.p.replace(/[^/]*$/, ""));
  if (!toc.length && nav) for (const a of page(await rd(nav.p)).querySelectorAll("nav a[href]")) push(a.textContent, a.getAttribute("href"), nav.p.replace(/[^/]*$/, ""));
  if (!toc.length) parts.forEach((p, i) => p.t.length > 200 && toc.push({ t: p.t.slice(0, 40).trim(), i }));
  toc.sort((a, b) => a.i - b.i);
  const imgs = {}, mime = p => /png$/i.test(p) ? "image/png" : /gif$/i.test(p) ? "image/gif" : /svg$/i.test(p) ? "image/svg+xml" : /webp$/i.test(p) ? "image/webp" : "image/jpeg";
  const cv = L.find(i => /cover-image/.test(i.x)) || man[meta("cover")] || L.find(i => /^image/.test(i.m) && /cover|portada|cubierta/i.test(i.p));
  if (cv && /^image/.test(cv.m)) set.add(cv.p);
  for (const p of set) { const f = z.file(p); if (f) imgs[p] = { m: mime(p), b: await f.async("arraybuffer") }; }
  prog(.95);
  return { title: mt("title") || file.name.replace(/\.epub$/i, ""), author: mt("creator"), series: meta("calibre:series"), cover: cv && imgs[cv.p] ? cv.p : "", parts, toc, imgs };
}
async function txt(file) {
  const s = (await file.text()).replace(/\r/g, ""), cut = /^\s*((?:cap[ií]tulo|chapter|pr[oó]logo|prologue|ep[ií]logo)\b.{0,80})$/gim, ix = [...s.matchAll(cut)].map(m => [m.index, m[1].trim()]);
  if (ix.length < 2) { ix.length = 0; for (let i = 0, n = 1; i < s.length;) { ix.push([i, "Parte " + n++]); let j = s.indexOf("\n", i + 15000); i = j < 0 ? s.length : j; } } else if (ix[0][0] > 200) ix.unshift([0, "Inicio"]);
  const d = document.implementation.createHTMLDocument(""), parts = ix.map(([a], k) => { const b = d.createElement("div"); for (const l of s.slice(a, ix[k + 1]?.[0]).split("\n")) if (l.trim()) { const p = d.createElement("p"); p.textContent = l.trim(); b.append(p); } return clean(b, "", {}, new Set); });
  return { title: file.name.replace(/\.txt$/i, ""), author: "", series: "", cover: "", parts, toc: ix.map(([, t], i) => ({ t, i })), imgs: {} };
}
window.leerArchivo = (f, prog) => {
  if (/\.epub$/i.test(f.name) || /epub/.test(f.type)) return epub(f, prog); if (/\.txt$/i.test(f.name)) return txt(f);
  throw Error(/\.pdf$/i.test(f.name) ? "Los PDF no se adaptan bien a la pantalla. Conviértelo antes a EPUB." : "Ese formato no se puede abrir. Usa EPUB o TXT.");
};
}
