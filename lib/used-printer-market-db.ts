import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createHash, createHmac } from "node:crypto";
import { cityFor, normalizePostalCode, usedPrinterConditions, validateSellerContact, type UsedPrinter } from "./used-printers";
import { lookupPostalAreas } from "./postal-areas";

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ownerToken = /^[0-9a-f]{64}$/;
export function ownerHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
export class MarketError extends Error { constructor(message: string, public status = 400) { super(message); } }
let schema: Promise<unknown> | undefined;
export async function marketDb() {
  if (!process.env.DATABASE_URL) throw new MarketError("El mercado compartido no está configurado.", 503);
  const sql = neon(process.env.DATABASE_URL);
  if (!schema) schema = sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS used_printer_listings (id UUID PRIMARY KEY, owner_hash TEXT NOT NULL, payload JSONB, published BOOLEAN NOT NULL DEFAULT FALSE, sold BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`ALTER TABLE used_printer_listings ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'pending'`,
    sql`ALTER TABLE used_printer_listings ADD COLUMN IF NOT EXISTS moderation_revision INTEGER NOT NULL DEFAULT 0`,
    sql`UPDATE used_printer_listings SET published=FALSE WHERE published AND moderation_status<>'approved'`,
    sql`CREATE INDEX IF NOT EXISTS used_printer_moderation_idx ON used_printer_listings(moderation_status,created_at)`,
    sql`CREATE INDEX IF NOT EXISTS used_printer_owner_idx ON used_printer_listings(owner_hash)`,
    sql`CREATE TABLE IF NOT EXISTS used_printer_photos (id UUID PRIMARY KEY, listing_id UUID NOT NULL REFERENCES used_printer_listings(id) ON DELETE CASCADE, content TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE INDEX IF NOT EXISTS used_printer_photo_listing_idx ON used_printer_photos(listing_id)`,
    sql`CREATE TABLE IF NOT EXISTS used_printer_rate_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at TIMESTAMPTZ NOT NULL)`
  ]).catch(error => { schema = undefined; throw error; });
  await schema;
  return sql;
}
const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
export function validateListing(input: unknown, id: string, photoIds: string[]): Omit<UsedPrinter, "createdAt"> {
  if (!input || typeof input !== "object") throw new MarketError("Datos inválidos.");
  const v = input as Record<string, unknown>;
  const brand = text(v.brand, 60), model = text(v.model, 90), description = text(v.description, 1500);
  const price = Number(v.price);
  if (!brand || !model || !description || !Number.isSafeInteger(price) || price < 1 || price > 999999999) throw new MarketError("Revisá marca, modelo, descripción y precio.");
  if (v.type !== "FDM" && v.type !== "Resina") throw new MarketError("Tecnología inválida.");
  const condition = usedPrinterConditions.find(c => c === v.condition);
  if (!condition) throw new MarketError("Estado inválido.");
  if (!Array.isArray(v.areas) || !v.areas.length || v.areas.length > 30) throw new MarketError("Agregá de 1 a 30 localidades de entrega.");
  const areas = v.areas.map((area: Record<string, unknown>) => {
    if (!area || typeof area !== "object") throw new MarketError("Localidad inválida.");
    const code = normalizePostalCode(text(area.code, 16)), label = text(area.label, 100);
    if (!code || !label) throw new MarketError("Localidad inválida.");
    const known = lookupPostalAreas(code).find(a => a.label === label) ?? cityFor(label);
    return { code, label, ...(known && typeof known.lat === "number" && typeof known.lng === "number" ? {lat: Math.round(known.lat * 100) / 100, lng: Math.round(known.lng * 100) / 100} : {}) };
  });
  const rawContact = v.contact as Record<string, unknown> | undefined;
  const contact = validateSellerContact(text(rawContact?.method, 20), text(rawContact?.value, 254));
  if (!contact || v.publicConsent !== true) throw new MarketError("Confirmá que el contacto comercial o de un adulto responsable está autorizado para publicarse.");
  const warrantyUntil = text(v.warrantyUntil, 10);
  if (v.warranty && (!/^\d{4}-\d{2}-\d{2}$/.test(warrantyUntil) || !Number.isFinite(Date.parse(warrantyUntil)))) throw new MarketError("Fecha de garantía inválida.");
  const hours = text(v.hours, 8);
  if (hours && (!/^\d+$/.test(hours) || Number(hours) > 100000)) throw new MarketError("Horas inválidas.");
  if (!photoIds.length || photoIds.some(p => !uuid.test(p)) || new Set(photoIds).size !== photoIds.length) throw new MarketError("Cargá al menos una foto válida.");
  return {id, brand, model, price, city: areas[0].label, areas, contact, condition, type: v.type, hours, age:text(v.age,60), description, accessories:text(v.accessories,400), modifications:text(v.modifications,400), faults:text(v.faults,400), maintenance:text(v.maintenance,100), warranty:v.warranty===true, warrantyUntil:v.warranty===true?warrantyUntil:undefined, photos:photoIds, sold:false};
}

// Short-lived pseudonymous rate limits protect the public upload endpoint without storing addresses.
export async function enforceMarketRate(sql: NeonQueryFunction<false,false>, request: Request, action: string) {
  const limit = action === "admin-login" ? 8 : action === "draft" ? 12 : action === "photo" ? 240 : 90;
  const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const bucket = createHmac("sha256",process.env.DATABASE_URL!).update(`${ip}:${action}:${Math.floor(Date.now()/3600000)}`).digest("hex");
  const [row] = await sql`INSERT INTO used_printer_rate_limits(bucket,count,expires_at) VALUES (${bucket},1,NOW()+INTERVAL '2 hours') ON CONFLICT (bucket) DO UPDATE SET count=used_printer_rate_limits.count+1 WHERE used_printer_rate_limits.count<${limit} RETURNING count`;
  if (!row) throw new MarketError("Demasiadas solicitudes. Volvé a intentar más tarde.",429);
  if (action === "draft") {
    await sql`DELETE FROM used_printer_rate_limits WHERE expires_at<NOW()`;
    await sql`DELETE FROM used_printer_listings WHERE payload IS NULL AND created_at<NOW()-INTERVAL '2 days'`;
    await sql`DELETE FROM used_printer_photos p USING used_printer_listings l WHERE l.id=p.listing_id AND l.payload IS NOT NULL AND p.created_at<NOW()-INTERVAL '2 days' AND NOT (l.payload->'photos' ? p.id::text)`;
  }
}
