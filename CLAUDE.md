# Mi lector

Lector de EPUB personal, oscuro y para móvil (iPhone, Safari). Web estática, sin compilar ni dependencias de servidor. Se publica con GitHub Pages y se instala en la pantalla de inicio.

Lo distinto de este lector: glosario, mapa y niveles de poder que **solo enseñan lo que el usuario ya ha leído**.

## Con quién trabajas

- Habla en español, directo y sin preámbulos. No es programador: explica qué cambia para él, no el código.
- Lee fantasía y novela web (Sanderson, Lord of the Mysteries, cultivación). Lee solo en el móvil y quiere una pantalla que canse poco: oscura, cálida y sin contrastes duros.
- No le cuentes nada de la trama de un libro que está leyendo. Pregunta por dónde va si hace falta.
- Señala primero lo que no funciona o es mala idea, y después propón.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Estructura y estilos. Cada bloque lleva sus estilos encima |
| `app.js` | Todo el lector, por secciones con comentario |
| `epub.js` | Convierte EPUB o TXT en capítulos limpios e imágenes |
| `pack.js` | Glosario, mapas y poderes de *El camino de los reyes* (textos propios) |
| `sw.js` | Funcionamiento sin conexión |
| `herramientas/ficha.py` | Extrae un EPUB, comprueba y empaqueta fichas |
| `docs/FICHA.md` | Formato de las fichas |
| `.claude/skills/nuevo-libro` | Pasos para preparar un libro nuevo |
| `pruebas/humo.py` | Prueba completa en pantalla de móvil |

## Cómo guarda las cosas

IndexedDB `mi-lector`. Almacén `f`: `b<id>` libro (capítulos, índice, imágenes), `c<id>` portada, `p<id>` imágenes que pone el usuario, `g<id>` ficha. Almacén `k`: un registro por libro, `ajustes` y `dias`. El id sale de `hash(título|autor)`: si cambia, el usuario pierde su avance.

Posiciones: un solo número para todo el libro. `K.full` une los capítulos con `\n` y `K.cum[i]` es el inicio de cada uno. `B.pos` es la página actual. `B.far` es **hasta dónde ha leído**.

## Reglas que no se rompen

1. **Nada más allá de `B.far`** en glosario, mapa, poder, búsqueda, repaso o avisos. Saltar adelante no sube `B.far`; solo sube leyendo seguido o si el usuario lo dice.
2. `B.far` se puede bajar. Ya pasó que se quedó en el 42 % estando en el 2 %.
3. El texto mostrado debe medir lo mismo que `part.t`. Si tocas la limpieza de `epub.js`, comprueba que subrayados y búsqueda siguen cayendo en su sitio.
4. **Ni libros, ni texto de libros, ni imágenes descargadas en el repositorio.** Es público. `libros/`, `trabajo/` y `*.ficha.json` están en `.gitignore`. Tampoco datos personales del usuario.
5. Un cambio no puede borrar avance, notas ni fichas. Si cambias cómo se guarda algo, convierte lo antiguo.
6. Sube `VERSION` en `sw.js` en cada publicación o los móviles seguirán con la versión vieja. Si añades un archivo, ponlo también en `BASE`.

## Tropiezos conocidos

- En el iPhone, los `Blob` guardados en IndexedDB no se pintaban. Por eso las imágenes se guardan como bytes y se muestran como `data:`.
- Las letras llegan tarde y descolocan las páginas: se recalcula en `document.fonts` `loadingdone`, al cargar cada imagen y al cambiar el tamaño.
- Los `id` de los degradados SVG chocan con los de la página si se repiten.
- El aviso flotante tapaba botones de los paneles: se oculta al abrir uno.
- Safari puede borrar los datos de webs que no se usan. Está mitigado con la instalación en pantalla de inicio y `Guardar copia`, no resuelto.

## Probar y publicar

```
pip install playwright && playwright install chromium webkit
python3 pruebas/humo.py
python3 -m http.server 8000
```

Pasa la prueba antes de cada subida. Corre en Chromium y en WebKit (el motor de Safari); `MOTORES=webkit` para uno solo. También falla si algún archivo del lector falta en `BASE` o si ha cambiado desde lo publicado (`origin/main`) sin subir `VERSION`. GitHub Pages: Settings → Pages → rama `main`, carpeta raíz.

## Decisiones tomadas

- No hay servidor ni IA dentro de la web. Las fichas se preparan con Claude Code y se cargan como archivo. El código aún conserva el panel «Preguntar a Claude»: solo sale si la página se abre como artefacto de Claude. No metas claves de API en la web, porque quedarían a la vista.
- PDF y libros con protección DRM, fuera.
- La versión que vive en Claude como artefacto es aparte. La buena desde ahora es esta.

## Sin comprobar

No se ha probado en un iPhone real sin conexión, ni la instalación en pantalla de inicio, ni las fichas con un libro completo.

## Ideas pendientes

- Probar «Nuevo libro» de principio a fin con un segundo libro.
- Fichas por saga: que el tomo 2 herede lo sabido del 1.
- Sincronizar entre dispositivos sin servidor propio.
- Paso de página con animación opcional.
- Ficha de personaje con relaciones (familia, bando) según lo leído.
