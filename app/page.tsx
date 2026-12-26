import type { Metadata } from "next";
import { ProductExplorer } from "./product-explorer";
import { getCatalogData, storeSources, stores } from "@/lib/catalog";
import { sanitizeSearchQuery } from "@/lib/security";
import { siteDescription } from "@/lib/site";
import { HomeJsonLd } from "./seo-json-ld";

export const metadata: Metadata = {
  description: siteDescription,
  alternates: {
    canonical: "/",
  },
};

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; tienda?: string; guardados?: string; contacto?: string }> }) {
  const { q, tienda, guardados, contacto } = await searchParams;
  const initialQuery = sanitizeSearchQuery(q);
  const { catalogFreshness, catalogProducts, filamentBrands, filamentMaterials } = await getCatalogData();

  return (
    <>
      <HomeJsonLd
        products={catalogProducts}
        productCount={catalogFreshness.productCount}
        storeCount={catalogFreshness.storeCount}
      />
      <ProductExplorer
        products={initialQuery ? catalogProducts : []}
        filamentBrands={filamentBrands}
        filamentMaterials={filamentMaterials}
        storeLinks={storeSources.map((source) => ({
          name: source.name,
          url: source.url,
          locations: source.locations,
          storeLocationSummary: source.storeLocationSummary,
          isOnlineOnly: source.isOnlineOnly,
        }))}
        stores={stores}
        catalogFreshness={catalogFreshness}
        initialQuery={initialQuery}
        initialStore={typeof tienda === "string" && stores.includes(tienda) ? tienda : "Todas"}
        initialSaved={guardados === "1"}
        initialContact={contacto === "store" || contacto === "recommendation" ? contacto : null}
      />
    </>
  );
}
