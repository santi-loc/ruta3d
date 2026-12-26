import { randomUUID } from "node:crypto";
import { marketDb, MarketError, enforceMarketRate, ownerHash, ownerToken, uuid, validateListing } from "@/lib/used-printer-market-db";
import type { UsedPrinter } from "@/lib/used-printers";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, {status, headers});
function fail(e: unknown) { if (e instanceof MarketError) return json({error:e.message}, e.status); console.error("Used printer market request failed", e instanceof Error ? e.name : "Unknown"); return json({error:"No se pudo conectar con el mercado. Intentá nuevamente."}, 503); }
function tokenFrom(request: Request) { const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? ""; return ownerToken.test(token) ? ownerHash(token) : null; }
const photoUrl = (id: string) => `/api/impresoras-usadas?foto=${id}`;
export async function GET(request: Request) {
  try {
    const sql = await marketDb(), foto = new URL(request.url).searchParams.get("foto");
    if (foto) {
      if (!uuid.test(foto)) return json({error:"Foto inexistente."}, 404);
      const hash = tokenFrom(request);
      const [row] = await sql`SELECT p.content FROM used_printer_photos p JOIN used_printer_listings l ON l.id=p.listing_id WHERE p.id=${foto} AND l.payload IS NOT NULL AND ((l.published AND l.moderation_status='approved') OR l.owner_hash=${hash ?? ""}) AND l.payload->'photos' ? ${foto}`;
      if (!row) return json({error:"Foto inexistente."},404);
      return new Response(Uint8Array.from(Buffer.from(row.content as string,"base64")), {headers:{"Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
    }
    const hash = tokenFrom(request);
    const rows = await sql`SELECT id, payload, sold, created_at, moderation_status, (owner_hash=${hash ?? ""}) AS owned FROM used_printer_listings WHERE payload IS NOT NULL AND ((published AND moderation_status='approved' AND NOT sold) OR owner_hash=${hash ?? ""}) ORDER BY created_at DESC`;
    return json({listings:rows.map(row => { const item = row.payload as UsedPrinter; return {...item, createdAt:new Date(row.created_at as string).getTime(), sold:row.sold, moderationStatus:row.moderation_status, photos:item.photos.map(photoUrl)}; }),ownedIds:rows.filter(r=>r.owned).map(r=>r.id)});
  } catch(e) {return fail(e);}
}
export async function POST(request: Request) {
  try {
    const hash = tokenFrom(request);
    if (!hash) throw new MarketError("Falta la autorización de la publicación.",401);
    if (Number(request.headers.get("content-length") ?? 0)>2_000_000) throw new MarketError("Solicitud demasiado grande.",413);
    const raw = await request.text();
    if (raw.length>2_000_000) throw new MarketError("Solicitud demasiado grande.",413);
    let body; try { body=JSON.parse(raw); } catch { throw new MarketError("Solicitud inválida."); }
    if (!body || typeof body!=="object") throw new MarketError("Solicitud inválida.");
    const { action, id } = body;
    if (typeof id!=="string" || !uuid.test(id)) throw new MarketError("Publicación inválida.");
    if (!["draft","photo","save","sold","delete"].includes(action)) throw new MarketError("Acción no válida.");
    const sql = await marketDb();
    await enforceMarketRate(sql,request,action);
    if (action === "draft") {
      await sql`INSERT INTO used_printer_listings(id,owner_hash) VALUES (${id},${hash}) ON CONFLICT (id) DO NOTHING`;
    }
    const [listing] = await sql`SELECT id, published, sold FROM used_printer_listings WHERE id=${id} AND owner_hash=${hash}`;
    if (!listing) throw new MarketError("Esta publicación no te pertenece.",403);
    if (action === "draft") return json({id});
    if (action === "photo") {
      const data = typeof body.data === "string" ? body.data.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1] : undefined;
      if (!data || data.length > 1_000_000) throw new MarketError("La foto no es válida o es demasiado pesada.");
      const bytes=Buffer.from(data,"base64");
      if (bytes.length < 4 || bytes[0]!==255 || bytes[1]!==216 || bytes.at(-2)!==255 || bytes.at(-1)!==217) throw new MarketError("La foto no es un JPEG válido.");
      const photoId = randomUUID();
      await sql`INSERT INTO used_printer_photos(id,listing_id,content) VALUES (${photoId},${id},${data})`;
      return json({photoId});
    }
    if (action === "save") {
      if (!Array.isArray(body.photoIds) || body.photoIds.some((p: unknown)=>typeof p!=="string" || !uuid.test(p))) throw new MarketError("Fotos inválidas.");
      const article=validateListing(body.item,id,body.photoIds);
      const [updated] = await sql`UPDATE used_printer_listings SET payload=${JSON.stringify(article)}::jsonb,published=FALSE,moderation_status='pending',moderation_revision=moderation_revision+1 WHERE id=${id} AND owner_hash=${hash} AND (SELECT count(*) FROM used_printer_photos WHERE listing_id=${id} AND id::text IN (SELECT jsonb_array_elements_text(${JSON.stringify(body.photoIds)}::jsonb)))=${body.photoIds.length} RETURNING id`;
      if (!updated) throw new MarketError("No se pudieron guardar todas las fotos.");
      return json({id});
    }
    if (action === "sold") { await sql`UPDATE used_printer_listings SET sold=${body.sold===true} WHERE id=${id} AND owner_hash=${hash} AND published`; return json({id}); }
    if (action === "delete") { await sql`DELETE FROM used_printer_listings WHERE id=${id} AND owner_hash=${hash}`; return json({id}); }
    throw new MarketError("Acción no válida.");
  } catch(e) { return fail(e); }
}
