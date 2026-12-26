import postalIndex from "@/data/postal-areas.json";
import type { PostalArea } from "@/lib/used-printers";

// Locality-level reference only. A four-digit code can cover multiple neighborhoods.
type PostalRow = [label: string, lat?: number, lng?: number];
const index = postalIndex as unknown as Record<string, PostalRow[]>;

// Explicit principal CPs listed for CABA neighborhoods; not an exhaustive street-level map.
// Source: https://codigopostalargentina.com/caba/
const neighborhoodCodes: Record<string, string[]> = {
  "Agronomía": ["1419", "1417"], "Belgrano": ["1428", "1426"],
  "Caballito": ["1405", "1424", "1406", "1416"], "Chacarita": ["1427", "1414"],
  "Coghlan": ["1430", "1428", "1429"], "Colegiales": ["1426"],
  "Flores": ["1406"], "Floresta": ["1407", "1406"], "La Paternal": ["1416", "1427"],
  "Liniers": ["1408"], "Mataderos": ["1440"], "Monte Castro": ["1417", "1407", "1408"],
  "Nueva Pompeya": ["1437"], "Núñez": ["1429", "1428"], "Palermo": ["1425", "1414", "1426"],
  "Parque Avellaneda": ["1407"], "Parque Chacabuco": ["1424", "1406"], "Parque Chas": ["1431", "1427"],
  "Parque Patricios": ["1437"], "Puerto Madero": ["1107"], "Recoleta": ["1425"],
  "Saavedra": ["1430", "1429", "1431"], "Vélez Sarsfield": ["1407"], "Versalles": ["1408"],
  "Villa Crespo": ["1414", "1416"], "Villa del Parque": ["1417"], "Villa Devoto": ["1419", "1417"],
  "Villa General Mitre": ["1416"], "Villa Lugano": ["1439"], "Villa Luro": ["1407", "1408", "1440"],
  "Villa Ortúzar": ["1427", "1430", "1431"], "Villa Pueyrredón": ["1419"],
};
export function lookupPostalAreas(code: string): PostalArea[] {
  if (!/^\d{4}$/.test(code)) return [];
  const rows = index[code] ?? [];
  const results = rows.map(([label, lat, lng]) => ({ code, label, ...(typeof lat === "number" && typeof lng === "number" ? { lat, lng } : {}) })).sort((a,b) => Number(b.lat !== undefined) - Number(a.lat !== undefined) || a.label.localeCompare(b.label,"es-AR"));
  const caba = results.find(area => area.label === "CABA");
  if (!caba) return results;
  // These suggestions share the city's approximate center; they are not precise barrio coordinates.
  const suggestions = Object.entries(neighborhoodCodes).filter(([, codes]) => codes.includes(code)).map(([name]) => ({ ...caba, label: name + ", CABA" }));
  return [...suggestions, ...results];
}
