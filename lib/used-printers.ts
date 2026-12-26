export const usedPrinterCities = [
  { label: "CABA", lat: -34.604, lng: -58.382 },
  { label: "Vicente López, Buenos Aires", lat: -34.527, lng: -58.481 },
  { label: "San Isidro, Buenos Aires", lat: -34.471, lng: -58.512 },
  { label: "San Fernando, Buenos Aires", lat: -34.443, lng: -58.558 },
  { label: "Tigre, Buenos Aires", lat: -34.425, lng: -58.579 },
  { label: "Morón, Buenos Aires", lat: -34.650, lng: -58.619 },
  { label: "Quilmes, Buenos Aires", lat: -34.721, lng: -58.255 },
  { label: "La Plata, Buenos Aires", lat: -34.921, lng: -57.954 },
  { label: "Mar del Plata, Buenos Aires", lat: -38.005, lng: -57.542 },
  { label: "Bahía Blanca, Buenos Aires", lat: -38.719, lng: -62.266 },
  { label: "Córdoba", lat: -31.417, lng: -64.184 },
  { label: "Rosario, Santa Fe", lat: -32.944, lng: -60.651 },
  { label: "Santa Fe", lat: -31.633, lng: -60.700 },
  { label: "Mendoza", lat: -32.890, lng: -68.846 },
  { label: "San Miguel de Tucumán", lat: -26.825, lng: -65.223 },
  { label: "Salta", lat: -24.789, lng: -65.411 },
  { label: "Neuquén", lat: -38.952, lng: -68.059 },
  { label: "Paraná, Entre Ríos", lat: -31.741, lng: -60.511 },
  { label: "Posadas, Misiones", lat: -27.363, lng: -55.901 },
  { label: "Comodoro Rivadavia, Chubut", lat: -45.865, lng: -67.482 },
] as const;
export const usedPrinterConditions = ["Como nueva", "Buen estado", "Con detalles", "Para reparar"] as const;
export type PrinterCondition = typeof usedPrinterConditions[number];
export type UsedPrinter = {
  id: string; brand: string; model: string; price: number; city: string; condition: PrinterCondition;
  type: "FDM" | "Resina"; hours: string; age: string; description: string; accessories: string; modifications: string; faults: string; maintenance: string;
  photos: string[]; createdAt: number; sold?: boolean; demo?: boolean; areas?: PostalArea[]; contact?: SellerContact; warranty?: boolean; warrantyUntil?: string; photoStore?: boolean; moderationStatus?: "pending" | "approved" | "rejected";
};
export function cityFor(label: string) { return usedPrinterCities.find(city => city.label === label); }
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function printerDistance(city: string, origin: string) {
  const a = cityFor(city), b = cityFor(origin);
  return a && b ? distanceKm(a, b) : null;
}
export function formatARS(price: number) { return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(price); }

export type PostalArea = { code: string; label: string; lat?: number; lng?: number };
export type SellerContact = { method: "whatsapp" | "email"; value: string };
export function normalizePostalCode(input: string) {
  const normalized = input.trim().toUpperCase().replace(/\s+/g, "");
  return /^\d{4}$/.test(normalized) ? normalized : /^[A-Z]\d{4}[A-Z]{3}$/.test(normalized) ? normalized.slice(1, 5) : /^[A-Z]\d{4}$/.test(normalized) ? normalized.slice(1) : null;
}
export function listingAreas(item: UsedPrinter): PostalArea[] {
  if (item.areas?.length) return item.areas;
  const city = cityFor(item.city);
  return [{ code: "", label: item.city, lat: city?.lat, lng: city?.lng }];
}
export function listingDistance(item: UsedPrinter, origin: string) {
  const center = cityFor(origin);
  if (!center) return null;
  const distances = listingAreas(item).flatMap(area => typeof area.lat === "number" && typeof area.lng === "number" ? [distanceKm({ lat: area.lat, lng: area.lng }, center)] : []);
  return distances.length ? Math.min(...distances) : null;
}
export function validateSellerContact(method: string, input: string): SellerContact | null {
  if (method === "whatsapp") {
    const value = input.trim().replace(/[+\s().-]/g, "");
    return /^[1-9]\d{7,14}$/.test(value) ? { method, value } : null;
  }
  if (method === "email") {
    const value = input.trim();
    return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value) && value.length <= 254 ? { method, value } : null;
  }
  return null;
}
export function sellerContactUrl(contact?: SellerContact) {
  if (!contact) return null;
  const valid = validateSellerContact(contact.method, contact.value);
  if (!valid) return null;
  return valid.method === "whatsapp" ? "https://wa.me/" + valid.value : "mailto:" + encodeURIComponent(valid.value).replace(/%40/g, "@");
}
