"use client";
import type { UsedPrinter } from "@/lib/used-printers";
const key = "ruta3d-market-owner-v1";
function token(create = false) {
  const existing = localStorage.getItem(key);
  if (existing && /^[0-9a-f]{64}$/.test(existing)) return existing;
  if (!create) return null;
  const value = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
  localStorage.setItem(key,value); return value;
}
const endpoint = "/api/impresoras-usadas";
async function responseData(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "No se pudo conectar al mercado.");
  return data;
}
export async function fetchMarket(): Promise<{listings: UsedPrinter[]; ownedIds: string[]}> {
  const secret = token();
  return responseData(await fetch(endpoint,{cache:"no-store",headers:secret?{Authorization:"Bearer "+secret}:{}}));
}
export async function fetchMarketPhoto(src:string,signal:AbortSignal) {
  const secret=token();
  const r=await fetch(src,{signal,cache:"no-store",headers:secret?{Authorization:"Bearer "+secret}:{}});
  if(!r.ok)throw new Error("Foto no disponible.");
  return r.blob();
}
async function action(body: Record<string,unknown>) {
  return responseData(await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token(true)},body:JSON.stringify(body)}));
}
export async function saveMarket(item: UsedPrinter) {
  await action({action:"draft",id:item.id});
  const photoIds: string[] = [];
  for (const src of item.photos) {
    const existing = src.match(/^\/api\/impresoras-usadas\?foto=([0-9a-f-]{36})$/i);
    if (existing) photoIds.push(existing[1]);
    else { const {photoId}=await action({action:"photo",id:item.id,data:src}); photoIds.push(photoId); }
  }
  await action({action:"save",id:item.id,item:{...item,photos:[],publicConsent:true},photoIds});
}
export async function deleteMarket(id:string) {await action({action:"delete",id});}
export async function soldMarket(id:string,sold:boolean) {await action({action:"sold",id,sold});}
