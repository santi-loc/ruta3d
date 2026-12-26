import { normalizePostalCode, type PostalArea } from "@/lib/used-printers";
import { lookupPostalAreas } from "@/lib/postal-areas";

// The service uses only the four-digit zone, never a complete CPA or street address.
export async function GET(request: Request) {
  const code = normalizePostalCode(new URL(request.url).searchParams.get("cp") ?? "");
  if (!code) return Response.json({ areas: [], error: "Código postal inválido." }, { status: 400 });
  const local = lookupPostalAreas(code);
  if (local.length) return Response.json({ areas: local, source: "local" });
  try {
    const response = await fetch("https://api.zippopotam.us/AR/" + code, { signal: AbortSignal.timeout(7000), next: { revalidate: 86400 } });
    if (response.status === 404) return Response.json({ areas: [] });
    if (!response.ok) throw new Error("Lookup failed");
    const data = await response.json() as { places?: Record<string, string>[] };
    const areas: PostalArea[] = [];
    for (const place of data.places ?? []) {
      const name = place["place name"]?.trim(), state = place.state?.trim();
      const lat = Number(place.latitude), lng = Number(place.longitude);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -56 || lat > -20 || lng < -76 || lng > -50) continue;
      const label = state && name !== state ? name + ", " + state : name;
      if (!areas.some(area => area.label === label)) areas.push({ code, label, lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 });
    }
    return Response.json({ areas, source: "external" });
  } catch {
    return Response.json({ areas: [], error: "No se pudo consultar el código postal. Elegí la localidad manualmente." }, { status: 503 });
  }
}
