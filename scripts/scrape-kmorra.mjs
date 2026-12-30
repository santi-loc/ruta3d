import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const STORE = { name: "KMORRA Store", domain: "kmorra.store", baseUrl: "https://kmorra.store" };
const FILAMENT_URL = STORE.baseUrl + "/filamentos";
const output = process.argv.find((arg) => arg.startsWith("--output="))?.slice(9) || "data/kmorra-products.json";
const money = (text) => Number(String(text ?? "").replace(/[^0-9]/g, ""));
const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function safeUrl(raw) {
  const url = new URL(raw, STORE.baseUrl);
  if (url.protocol !== "https:" || url.hostname !== STORE.domain) throw new Error("Unexpected KMORRA URL");
  return url.href;
}

export function printerProduct(row) {
  const lines = row.text.split("\n").map((line) => line.trim()).filter(Boolean);
  const statusIndex = lines.findIndex((line) => /^(Preventa|En stock|Consultar stock|Sin stock|Pocas unidades)$/i.test(line));
  if (statusIndex < 0) throw new Error("Missing printer stock status");
  const [status, brand, model] = lines.slice(statusIndex, statusIndex + 3);
  const price = money(lines[lines.indexOf("1 pago") + 1]);
  const transfer = money(lines[lines.indexOf("Transferencia") + 1]);
  if (!brand || !model || !lines.includes("1 pago") || !price || !transfer) throw new Error("Incomplete printer card");
  const url = safeUrl(row.href);
  const preorder = /^preventa$/i.test(status);
  const available = /^(En stock|Pocas unidades)$/i.test(status);
  return {
    id: "kmorra-printer-" + slug(new URL(url).pathname.split("/").filter(Boolean).at(-1)),
    store: STORE.name, domain: STORE.domain, name: "Impresora 3D " + brand + " " + model,
    brand, category: "Impresoras", currency: "ARS", price,
    transferPrice: transfer < price ? transfer : null,
    stockLabel: available ? status : "Consultar", available,
    purchaseModes: preorder ? ["Preventa"] : available ? ["Entrega inmediata"] : [],
    tags: [brand, ...(preorder ? ["Preventa"] : [])],
    url, image: row.img ? safeUrl(row.img) : null, variants: [],
  };
}

export function filamentProduct(row) {
  const title = row.brand.split(" · ")[0];
  const brand = title.split(" ")[0];
  const material = title.slice(brand.length).trim();
  const price = money(row.price);
  const available = /en stock/i.test(row.stock);
  if (!row.sku || !material || !row.color || !price) throw new Error("Incomplete filament selection");
  return {
    id: "kmorra-filament-" + slug(row.sku),
    sourceProductId: row.sku, store: STORE.name, domain: STORE.domain,
    name: "Filamento " + title + " " + row.color + " 1 kg 1,75 mm",
    brand, category: "Filamento", currency: "ARS", price, transferPrice: null,
    stockLabel: available ? (/queda/i.test(row.stock) ? "Pocas unidades" : "En stock") : "Consultar",
    available, color: row.color, tags: [brand, material, row.color],
    image: row.img ? safeUrl(row.img) : null, url: FILAMENT_URL, variants: [],
  };
}

async function main() {
  // This storefront renders its catalog with JavaScript. Use the public product
  // cards and color selector instead of relying on private or undocumented APIs.
  const module = process.env.KMORRA_PLAYWRIGHT_PATH
    ? pathToFileURL(path.resolve(process.env.KMORRA_PLAYWRIGHT_PATH)).href
    : "playwright";
  const { chromium } = await import(module).catch(() => {
    throw new Error("Install Playwright and Chromium, or set KMORRA_PLAYWRIGHT_PATH (see README).");
  });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(STORE.baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("a.pz-ficha").first().waitFor({ timeout: 60000 });
    const rows = await page.locator("a.pz-ficha").evaluateAll((cards) => cards.map((a) => ({
      href: a.href, text: a.innerText, img: a.querySelector("img")?.src,
    })));
    const printers = rows.map(printerProduct);
    await page.goto(FILAMENT_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator("button.sw").first().waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Ver foto real" }).click();
    const count = await page.locator("button.sw").count();
    const filaments = [];
    for (let i = 0; i < count; i++) {
      await page.locator("button.sw").nth(i).click();
      const row = await page.evaluate(() => ({
        sku: document.querySelector('button.sw[aria-pressed="true"]')?.getAttribute("data-sku"),
        brand: document.querySelector("#pb")?.innerText,
        color: document.querySelector("#pn")?.innerText,
        stock: document.querySelector("#stk")?.innerText,
        price: document.querySelector("#pp")?.innerText,
        img: Array.from(document.querySelectorAll("img")).find((x) => x.src.startsWith("https:") && x.alt.includes("·"))?.src,
      }));
      filaments.push(filamentProduct(row));
    }
    const products = [...printers, ...filaments];
    if (!printers.length || !filaments.length || new Set(products.map((p) => p.id)).size !== products.length) {
      throw new Error("Incomplete or duplicate KMORRA catalog");
    }
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify({ store: STORE, scrapedAt: new Date().toISOString(), count: products.length, products }, null, 2) + "\n");
    console.log("KMORRA:", printers.length, "impresoras,", filaments.length, "filamentos");
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
