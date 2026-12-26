import type { Metadata } from "next";
import { getCatalogData, storeSources, stores } from "@/lib/catalog";
import { sanitizeSearchQuery } from "@/lib/security";
import { UsedPrinterMarketplace } from "./marketplace";

export const metadata: Metadata = { title: "Impresoras 3D usadas", robots: { index: false, follow: false } };

export default async function UsedPrintersPage({ searchParams }: { searchParams: Promise<{ q?: string; publicar?: string }> }) {
  const params = await searchParams;
  const { catalogProducts } = await getCatalogData();
  const models = ["Ender 3 V2", "A1 Mini", "Kobra 2", "P1S"];
  const demoImages = Object.fromEntries(models.map(model => {
    const product = catalogProducts.find(p => (p.isFdmPrinter || p.isResinPrinter) && p.image && p.name.toLowerCase().includes(model.toLowerCase()));
    return [model, product?.image ?? ""];
  }));
  const storeMenuGroups = ["CABA", "Buenos Aires", "Córdoba", "Santa Fe", "Online"].map(label => ({
    label,
    stores: storeSources.filter(source => stores.includes(source.name) && (label === "Online" ? source.isOnlineOnly : source.locations.some(location => (location.area === "La Plata" ? "Buenos Aires" : location.area) === label))).map(source => ({ name: source.name, summary: source.storeLocationSummary, url: source.url })).sort((a,b) => a.name.localeCompare(b.name,"es")),
  })).filter(group => group.stores.length);
  return <UsedPrinterMarketplace storeMenuGroups={storeMenuGroups} demoImages={demoImages} initialQuery={sanitizeSearchQuery(params.q)} initialPublish={params.publicar === "1"} />;
}
