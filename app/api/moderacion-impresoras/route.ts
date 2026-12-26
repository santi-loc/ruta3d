import { adminConfigured, endAdminSession, isMarketAdmin, startAdminSession, validAdminPassword } from "@/lib/market-admin-auth";
import { marketDb, MarketError, enforceMarketRate, uuid } from "@/lib/used-printer-market-db";
import type { UsedPrinter } from "@/lib/used-printers";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
function fail(e:unknown){if(e instanceof MarketError)return json({error:e.message},e.status);console.error("Market moderation failed",e instanceof Error?e.name:"Unknown");return json({error:"No se pudo completar la operación."},503);}
export async function GET(request:Request){
  try {
    if(!adminConfigured())return json({error:"Configurá MARKET_ADMIN_PASSWORD en Vercel para activar el panel.",configured:false},503);
    if(!await isMarketAdmin())return json({error:"Iniciá sesión para revisar las publicaciones."},401);
    const sql=await marketDb(),foto=new URL(request.url).searchParams.get("foto");
    if(foto){
      if(!uuid.test(foto))return json({error:"Foto inexistente."},404);
      const [row]=await sql`SELECT p.content FROM used_printer_photos p JOIN used_printer_listings l ON l.id=p.listing_id WHERE p.id=${foto} AND l.payload IS NOT NULL AND l.payload->'photos' ? ${foto}`;
      if(!row)return json({error:"Foto inexistente."},404);
      return new Response(Uint8Array.from(Buffer.from(row.content as string,"base64")),{headers:{...headers,"Content-Type":"image/jpeg"}});
    }
    const rows=await sql`SELECT id,payload,sold,created_at,moderation_status,moderation_revision FROM used_printer_listings WHERE payload IS NOT NULL ORDER BY created_at DESC`;
    return json({listings:rows.map(row=>{const item=row.payload as UsedPrinter;return {...item,createdAt:new Date(row.created_at as string).getTime(),sold:row.sold,moderationStatus:row.moderation_status,revision:row.moderation_revision,photos:item.photos.map(id=>`/api/moderacion-impresoras?foto=${id}`)}})});
  } catch(e){return fail(e);}
}
export async function POST(request:Request){
  try{
    if(!adminConfigured())return json({error:"Configurá MARKET_ADMIN_PASSWORD en Vercel.",configured:false},503);
    if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Origen no autorizado."},403);
    if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Solicitud inválida."},400);
    const raw=await request.text();if(raw.length>4096)return json({error:"Solicitud demasiado grande."},413);
    let body;try{body=JSON.parse(raw)}catch{return json({error:"Solicitud inválida."},400)}
    if(!body||typeof body!=="object")return json({error:"Solicitud inválida."},400);
    if(body.action==="login"){
      const sql=await marketDb();await enforceMarketRate(sql,request,"admin-login");
      if(!validAdminPassword(body.password))return json({error:"Contraseña incorrecta."},401);
      await startAdminSession();return json({ok:true});
    }
    if(!await isMarketAdmin())return json({error:"Iniciá sesión."},401);
    if(body.action==="logout"){await endAdminSession();return json({ok:true});}
    if(typeof body.id!=="string"||!uuid.test(body.id)||!Number.isInteger(body.revision)||body.revision<0)return json({error:"Publicación inválida."},400);
    const status=body.action==="approve"?"approved":body.action==="reject"?"rejected":null;
    if(!status|| (status==="approved"&&body.reviewed!==true))return json({error:"Revisá el contenido antes de aprobar."},400);
    const sql=await marketDb();
    const [row]=await sql`UPDATE used_printer_listings SET moderation_status=${status},published=${status==="approved"},moderation_revision=moderation_revision+1 WHERE id=${body.id} AND payload IS NOT NULL AND moderation_revision=${body.revision} RETURNING id`;
    if(!row)return json({error:"La publicación cambió. Actualizá la lista antes de volver a revisarla."},409);
    return json({ok:true});
  }catch(e){return fail(e);}
}
