import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const adminCookie = "ruta3d_market_admin";
const sessionSeconds = 60 * 60 * 8;
const secret = () => process.env.MARKET_ADMIN_PASSWORD ?? "";
const digest = (v: string) => createHash("sha256").update(v).digest();
const signature = (v: string) => createHmac("sha256", secret()).update(v).digest("hex");
export const adminConfigured = () => secret().length >= 16;
export function validAdminPassword(input: unknown) {
  return adminConfigured() && typeof input === "string" && input.length <= 512 && timingSafeEqual(digest(input),digest(secret()));
}
export async function isMarketAdmin() {
  if (!adminConfigured()) return false;
  const value = (await cookies()).get(adminCookie)?.value ?? "";
  const match = /^(\d+)\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(value);
  if (!match || Number(match[1]) <= Date.now() || Number(match[1]) > Date.now()+sessionSeconds*1000) return false;
  return timingSafeEqual(Buffer.from(match[3],"hex"),Buffer.from(signature(`${match[1]}.${match[2]}`),"hex"));
}
export async function startAdminSession() {
  const payload = `${Date.now()+sessionSeconds*1000}.${randomBytes(16).toString("hex")}`;
  (await cookies()).set(adminCookie,`${payload}.${signature(payload)}`,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:sessionSeconds});
}
export async function endAdminSession() { (await cookies()).delete(adminCookie); }
