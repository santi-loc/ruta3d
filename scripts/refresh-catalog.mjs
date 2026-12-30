import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const scrapers = [
  {
    name: "3DTisk",
    script: "scripts/scrape-3dtisk.mjs",
    output: "data/3dtisk-products.json",
  },
  {
    name: "3Dimension",
    script: "scripts/scrape-3dimension.mjs",
    output: "data/3dimension-products.json",
  },
  {
    name: "Creaxis 3D",
    script: "scripts/scrape-creaxis.mjs",
    output: "data/creaxis-products.json",
  },
  {
    name: "Dino 3D",
    script: "scripts/scrape-dino3d.mjs",
    output: "data/dino3d-products.json",
  },
  {
    name: "Erexit 3D",
    script: "scripts/scrape-erexit3d.mjs",
    output: "data/erexit3d-products.json",
  },
  {
    name: "Filacolor",
    script: "scripts/scrape-filacolor.mjs",
    output: "data/filacolor-products.json",
  },
  {
    name: "Laboratorio 3D",
    script: "scripts/scrape-laboratorio3d.mjs",
    output: "data/laboratorio3d-products.json",
  },
  {
    name: "i3D Tienda",
    script: "scripts/scrape-i3dtienda.mjs",
    output: "data/i3dtienda-products.json",
  },
  {
    name: "Gprint 3D",
    script: "scripts/scrape-gprint3d.mjs",
    output: "data/gprint3d-products.json",
  },
  {
    name: "Global Value",
    script: "scripts/scrape-globalvalue.mjs",
    output: "data/globalvalue-products.json",
  },
  {
    name: "Lefasoc",
    script: "scripts/scrape-lefasoc.mjs",
    output: "data/lefasoc-products.json",
  },
  {
    name: "TP3D",
    script: "scripts/scrape-tp3d.mjs",
    output: "data/tp3d-products.json",
  },
  {
    name: "Proyecto Color",
    script: "scripts/scrape-proyectocolor.mjs",
    output: "data/proyectocolor-products.json",
  },
  {
    name: "KMORRA Store",
    script: "scripts/scrape-kmorra.mjs",
    output: "data/kmorra-products.json",
  },
  {
    name: "Kimera 3D",
    script: "scripts/scrape-kimera3d.mjs",
    output: "data/kimera3d-products.json",
  },
  {
    name: "Osiris 3D",
    script: "scripts/scrape-osiris3d.mjs",
    output: "data/osiris3d-products.json",
  },
  {
    name: "Todo 3D",
    script: "scripts/scrape-todo3dsf.mjs",
    output: "data/todo3dsf-products.json",
  },
  {
    name: "Trimetra 3D",
    script: "scripts/scrape-trimetra3d.mjs",
    output: "data/trimetra3d-products.json",
  },
  {
    name: "WeTech",
    script: "scripts/scrape-wetech.mjs",
    output: "data/wetech-products.json",
  },
  {
    name: "Llaveprint",
    script: "scripts/scrape-llaveprint.mjs",
    output: "data/llaveprint-products.json",
  },
  {
    name: "Star Impression 3D",
    script: "scripts/scrape-starimpression3d.mjs",
    output: "data/starimpression3d-products.json",
  },
  {
    name: "Tecknicam 3D",
    script: "scripts/scrape-tecknicam3d.mjs",
    output: "data/tecknicam3d-products.json",
  },
];

const manifestPath = "data/catalog-refresh.json";
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_SCRAPER_TIMEOUT_MS = 8 * 60 * 1000;

function positiveIntegerEnv(name, fallback) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const concurrency = positiveIntegerEnv("CATALOG_REFRESH_CONCURRENCY", DEFAULT_CONCURRENCY);
const scraperTimeoutMs = positiveIntegerEnv("CATALOG_REFRESH_TIMEOUT_MS", DEFAULT_SCRAPER_TIMEOUT_MS);

function runScraper(scraper, outputPath) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scraper.script, `--output=${outputPath}`], {
      stdio: "inherit",
    });
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
    }, scraperTimeoutMs);

    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      resolve({
        ok: code === 0,
        reason: signal === "SIGTERM" ? `timeout after ${Math.round(scraperTimeoutMs / 1000)}s` : signal ? `signal ${signal}` : `exit ${code}`,
      });
    });

    child.on("error", (error) => {
      clearTimeout(timeout);
      resolve({
        ok: false,
        reason: error.message,
      });
    });
  });
}

async function readCatalog(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function validateCatalog(filePath, storeName) {
  const catalog = await readCatalog(filePath);
  const scrapedAt = new Date(catalog.scrapedAt);

  if (!catalog || catalog.store?.name !== storeName) {
    throw new Error(`catalog store mismatch for ${storeName}`);
  }

  if (!Number.isFinite(scrapedAt.getTime())) {
    throw new Error(`catalog has invalid scrapedAt for ${storeName}`);
  }

  if (!Array.isArray(catalog.products) || catalog.products.length === 0) {
    throw new Error(`catalog has no products for ${storeName}`);
  }

  return {
    count: catalog.products.length,
    scrapedAt: scrapedAt.toISOString(),
  };
}

async function previousStoreState(scraper) {
  try {
    const previous = await validateCatalog(scraper.output, scraper.name);
    return {
      count: previous.count,
      scrapedAt: previous.scrapedAt,
    };
  } catch {
    return {
      count: 0,
      scrapedAt: null,
    };
  }
}

async function readPreviousFullRefresh() {
  try {
    const manifest = await readCatalog(manifestPath);
    return manifest.lastSuccessfulFullRefreshAt ?? null;
  } catch {
    return null;
  }
}

async function refreshStore(scraper, temporaryDirectory) {
  const temporaryOutput = path.join(temporaryDirectory, path.basename(scraper.output));
  const previous = await previousStoreState(scraper);
  const run = await runScraper(scraper, temporaryOutput);

  if (!run.ok) {
    return {
      store: scraper.name,
      status: "stale",
      reason: run.reason,
      count: previous.count,
      scrapedAt: previous.scrapedAt,
    };
  }

  try {
    const next = await validateCatalog(temporaryOutput, scraper.name);
    await copyFile(temporaryOutput, scraper.output);
    return {
      store: scraper.name,
      status: "updated",
      count: next.count,
      scrapedAt: next.scrapedAt,
    };
  } catch (error) {
    return {
      store: scraper.name,
      status: "stale",
      reason: error instanceof Error ? error.message : "invalid scraper output",
      count: previous.count,
      scrapedAt: previous.scrapedAt,
    };
  }
}

async function runLimited(items, limit, task) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await task(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));

  return results;
}

const temporaryDirectory = await mkdir(path.join(os.tmpdir(), `ruta3d-refresh-${process.pid}`), { recursive: true })
  .then(() => path.join(os.tmpdir(), `ruta3d-refresh-${process.pid}`));
const startedAt = new Date().toISOString();
let results = [];

try {
  console.log(`Actualizando ${scrapers.length} catálogos con concurrencia ${concurrency} y timeout ${Math.round(scraperTimeoutMs / 1000)}s por tienda...`);
  results = await runLimited(scrapers, concurrency, (scraper) => refreshStore(scraper, temporaryDirectory));
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

const refreshedAt = new Date().toISOString();
const staleStores = results.filter((result) => result.status === "stale");
const updatedStores = results.filter((result) => result.status === "updated");
const scrapedDates = results
  .map((result) => result.scrapedAt ? new Date(result.scrapedAt) : null)
  .filter((date) => date && Number.isFinite(date.getTime()));
const manifest = {
  startedAt,
  refreshedAt,
  status: staleStores.length ? "partial" : "ok",
  lastSuccessfulFullRefreshAt: staleStores.length ? await readPreviousFullRefresh() : refreshedAt,
  updatedStores: updatedStores.length,
  staleStores: staleStores.length,
  oldestScrapedAt: scrapedDates.length ? new Date(Math.min(...scrapedDates.map((date) => date.getTime()))).toISOString() : null,
  newestScrapedAt: scrapedDates.length ? new Date(Math.max(...scrapedDates.map((date) => date.getTime()))).toISOString() : null,
  stores: results,
};

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`\nCatálogos actualizados: ${updatedStores.length}/${results.length}`);

if (staleStores.length) {
  console.warn("Catálogos preservados desde el último scrape bueno:");
  for (const result of staleStores) {
    console.warn(`- ${result.store}: ${result.reason}; datos previos de ${result.scrapedAt ?? "fecha no informada"}`);
  }
}

if (!updatedStores.length) {
  console.error("No se actualizó ninguna tienda. Se conservan datos previos, pero el refresh diario debe revisarse.");
  process.exitCode = 1;
}
