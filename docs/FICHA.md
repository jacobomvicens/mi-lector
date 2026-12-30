# Formato de una ficha

Una ficha es un JSON con lo que el lector sabe de un libro. Se carga en el móvil con **Añadir libro**, igual que un EPUB, y se une al libro por título y autor. Manda sobre lo que haya en `pack.js`.

```json
{
  "app": "mi-lector-ficha",
  "v": 1,
  "libro": { "titulo": "El faro", "autor": "Nombre Apellido" },
  "desde": "Prólogo",
  "base": ["Marea roja"],
  "hilos": { "M": ["Marta", "#8fb3c9"] },
  "caps": { "Prólogo": "M|Marta|El puerto|puerto", "1": "M|Marta|El faro|" },
  "mapas": [{ "t": "La isla", "s": "vista general", "libre": 1, "im": ["mapa-isla"], "pins": { "puerto": ["El puerto", 42.5, 61] } }],
  "fotos": { "Marta": ["marta", "1"], "El faro": "image0012" },
  "glos": [
    { "nombre": "Marta", "tipo": "persona", "formas": ["Marta"], "notas": [["", "Farera de la isla."], ["3", "Sabe quién apagó la luz."]] },
    { "nombre": "Marea roja", "tipo": "mundo", "formas": ["marea roja", "mareas rojas"], "mayus": false, "notas": [["", "Crecida que llega cada siete años."]] }
  ],
  "poder": [["Los guardianes", [["1", "Aprendiz", "Enciende luces pequeñas."]]]],
  "fuentes": { "mapa-isla": "https://… · autor · licencia o «uso personal»" }
}
```

| Campo | Qué es |
| --- | --- |
| `libro` | Título y autor **idénticos** a los de `indice.json`. Si no, no se une |
| `desde` | Capítulo donde empieza la historia. Lo anterior (sinopsis, créditos) se ignora |
| `base` | Entradas visibles desde el primer momento. Solo conceptos sin spoilers |
| `hilos` | Letra → nombre y color de cada línea argumental |
| `caps` | Capítulo → `hilo\|a quién seguimos\|dónde\|chincheta` (chincheta puede ir vacía) |
| `mapas` | `im`: nombre de imagen sin extensión; varias se pegan en horizontal. `pins`: nombre, x %, y % y, si es un sitio que solo se nombra, la entrada del glosario que lo hace salir (`["Roma", 40, 55, "Roma"]`). Las demás salen al empezar un capítulo que las lleve en `caps`. El mapa es visible con `libre: 1`, tras el capítulo `tras`, o cuando la lámina ya ha salido en el libro |
| `fotos` | Entrada del glosario → imagen, o `[imagen, capítulo]` para que salga tras terminarlo |
| `glos` | `tipo`: persona, lugar, mundo o poder. `formas`: cómo aparece escrito. `mayus: false` ignora mayúsculas. `min`: no buscarlo antes de ese capítulo. `notas`: `[capítulo que hay que TERMINAR, texto]`; la primera lleva `""` y se ve cuando el nombre sale por primera vez |
| `poder` | Título y peldaños `[capítulo, nombre, explicación]` |
| `fuentes` | De dónde sale cada imagen descargada. Obligatorio |

Claves de capítulo: el número (`"12"`), `"I.3"` para interludios, `"Preludio"`, `"Prólogo"`, `"Epílogo"`, `"Extra"`. Valen también los títulos en inglés («Chapter 12» es `"12"`, «Prologue» es `"Prólogo"`, «Extra Chapter» es `"Extra"`). Son las de `indice.json`.
