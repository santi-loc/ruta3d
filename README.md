# Ruta 3D

Comparador argentino de precios para productos de impresion 3D.

El MVP muestra filtros por categoria, tienda, marca, material, stock, orden por
mejor precio disponible y links de oferta. Erexit 3D, Laboratorio 3D, TP3D,
Proyecto Color, Kimera 3D, Osiris 3D, Todo 3D y Trimetra 3D ya tienen datos reales conectados.

## Comandos

```bash
pnpm run dev
pnpm run build
pnpm run refresh:catalog
pnpm run scrape:erexit3d
pnpm run scrape:laboratorio3d
pnpm run scrape:tp3d
pnpm run scrape:proyectocolor
pnpm run scrape:kimera3d
pnpm run scrape:trimetra3d
```

## Scrapers conectados

Los scrapers estan en:

- `scripts/scrape-erexit3d.mjs`
- `scripts/scrape-laboratorio3d.mjs`
- `scripts/scrape-tp3d.mjs`
- `scripts/scrape-proyectocolor.mjs`
- `scripts/scrape-kimera3d.mjs`
- `scripts/scrape-osiris3d.mjs`
- `scripts/scrape-todo3dsf.mjs`
- `scripts/scrape-trimetra3d.mjs`

Extraen desde sus catalogos y paginas sucesivas:

- nombre
- categoria inferida
- precio
- precio con transferencia
- stock acumulado por variantes
- marca
- tags
- imagen
- link canonico
- variantes

Salida principal:

```bash
data/erexit3d-products.json
data/laboratorio3d-products.json
data/tp3d-products.json
data/proyectocolor-products.json
data/kimera3d-products.json
data/osiris3d-products.json
data/todo3dsf-products.json
data/trimetra3d-products.json
```

Para probar solo la primera pagina:

```bash
pnpm run scrape:erexit3d:sample
pnpm run scrape:laboratorio3d:sample
pnpm run scrape:tp3d:sample
pnpm run scrape:proyectocolor:sample
pnpm run scrape:trimetra3d:sample
```

## KMORRA Store

El catálogo se genera a partir del tablero público de impresoras y del selector de filamentos de la tienda. Para refrescarlo localmente, instalar Playwright y Chromium en un directorio aislado:

```bash
npm install --prefix /tmp/ruta3d-kmorra playwright@1.51.1
/tmp/ruta3d-kmorra/node_modules/.bin/playwright install chromium
export KMORRA_PLAYWRIGHT_PATH=/tmp/ruta3d-kmorra/node_modules/playwright/index.mjs
pnpm run scrape:kmorra
```

GitHub Actions prepara automáticamente el navegador para el refresh diario.

## Actualizacion regular

El catalogo se refresca de forma atomica con:

```bash
pnpm run refresh:catalog
```

Ese comando corre todos los scrapers contra archivos temporales, valida cada
resultado y recien despues reemplaza los JSON publicos. Si una tienda falla, se
conserva su ultimo JSON bueno y `data/catalog-refresh.json` registra que esa
tienda quedo con datos previos para que la web pueda mostrar la fecha.

Hay dos automatizaciones preparadas:

- Codex tiene una automatizacion diaria activa a las 05:00 de Argentina para
  correr el refresh, validar, commitear `data/*-products.json` y
  `data/catalog-refresh.json`, y desplegar si el deploy configurado esta
  disponible.
- `.github/workflows/refresh-catalog.yml` corre el mismo refresh todos los dias
  a las 08:00 UTC cuando el proyecto este conectado a GitHub Actions.

Como la app consume JSON estatico en build, los cambios scrapeados se ven en la
web publica despues de commitear y desplegar una nueva version.

## Estructura de la pantalla

- `lib/catalog.ts` normaliza los productos, precomputa texto de busqueda,
  categorias derivadas, marca, material y mejor precio.
- `app/page.tsx` es un server component liviano que entrega los datos ya
  normalizados.
- `app/product-explorer.tsx` contiene la interfaz interactiva de busqueda,
  filtros, orden y paginacion progresiva.

### Localidades por código postal de impresoras usadas

`data/postal-areas.json` es un índice local de referencia (2.530 zonas postales, 23.867 combinaciones de localidad y código), derivado de los datos geográficos publicados por [XtnPaez/cod_pos_AR](https://github.com/XtnPaez/cod_pos_AR/tree/main/provincias), que a su vez se basan en consultas a Correo Argentino. Los datos son no oficiales; no permiten validar el CPA completo. Las coordenadas disponibles se redondean a dos decimales para representar una zona aproximada. Las sugerencias explícitas de algunos barrios de CABA se basan en [esta tabla de CP principales](https://codigopostalargentina.com/caba/), y conservan el centro aproximado de CABA cuando no hay coordenadas barriales. El formulario permite corregir o ingresar manualmente una localidad; si el código no está en el índice se consulta Zippopotam.us.
