"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { SiteHeader, type HeaderStoreGroup } from "../site-header";
import { useRouter } from "next/navigation";
import { PostalFields } from "./postal-fields";
import { getPhotos, putPhotos } from "./photos";
import { fetchMarket, fetchMarketPhoto, saveMarket, deleteMarket, soldMarket } from "./shared-market";
import { MarketMap } from "./market-map";
import { formatARS, listingDistance, listingAreas, sellerContactUrl, validateSellerContact, usedPrinterCities, usedPrinterConditions, type PostalArea, type UsedPrinter, type PrinterCondition } from "@/lib/used-printers";
import "./marketplace.css";

const storageKey = "ruta3d-used-printers-v1";
const changeEvent = "ruta3d-used-printers-changed";
const emptyStorage = '{"listings":[],"favorites":[]}';
type Storage = { listings: UsedPrinter[]; favorites: string[] };
function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  window.addEventListener("filtrar-3d-theme-change", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("filtrar-3d-theme-change", callback);
  };
}
function snapshot() { try { return localStorage.getItem(storageKey) ?? emptyStorage; } catch { return emptyStorage; } }
function getTheme() { try { return localStorage.getItem("filtrar-3d-theme") !== "light"; } catch { return true; } }
function readStorage(raw: string): Storage {
  try {
    const data = JSON.parse(raw);
    return { listings: Array.isArray(data.listings) ? data.listings : [], favorites: Array.isArray(data.favorites) ? data.favorites : [] };
  } catch { return JSON.parse(emptyStorage); }
}
function writeStorage(data: Storage) {
  localStorage.setItem(storageKey, JSON.stringify(data));
  window.dispatchEvent(new Event(changeEvent));
}
const demoBase = { type: "FDM" as const, age: "1 año", description: "Publicación ficticia para probar la sección. No es una oferta real.", accessories: "Sin informar", modifications: "Sin informar", faults: "Sin informar", maintenance: "Sin informar", createdAt: 0, demo: true };
function demos(images: Record<string, string>): UsedPrinter[] {
  return [
    { id: "demo-1", brand: "Creality", model: "Ender 3 V2", price: 180000, city: "Vicente López, Buenos Aires", condition: "Buen estado", hours: "450" },
    { id: "demo-2", brand: "Bambu Lab", model: "A1 Mini", price: 410000, city: "San Isidro, Buenos Aires", condition: "Como nueva", hours: "120" },
    { id: "demo-3", brand: "Anycubic", model: "Kobra 2", price: 260000, city: "CABA", condition: "Buen estado", hours: "320" },
    { id: "demo-4", brand: "Bambu Lab", model: "P1S", price: 840000, city: "Córdoba", condition: "Con detalles", hours: "800" },
  ].map((item) => ({ ...demoBase, ...item, condition: item.condition as PrinterCondition, photos: images[item.model] ? [images[item.model]] : [] }));
}
function CityOptions() { return <>{usedPrinterCities.map(city => <option value={city.label} key={city.label}>{city.label}</option>)}</>; }
function Photo({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const [objectUrl,setObjectUrl]=useState("");
  const fromMarket=Boolean(src?.startsWith("/api/impresoras-usadas?foto="));
  useEffect(()=>{
    setFailed(false);setObjectUrl("");
    if(!src||!fromMarket)return;
    const abort=new AbortController();let url="";
    void fetchMarketPhoto(src,abort.signal).then(blob=>{if(!abort.signal.aborted){url=URL.createObjectURL(blob);setObjectUrl(url);}}).catch(()=>{if(!abort.signal.aborted)setFailed(true);});
    return ()=>{abort.abort();if(url)URL.revokeObjectURL(url);};
  },[src,fromMarket]);
  const visible=fromMarket?objectUrl:src;
  // eslint-disable-next-line @next/next/no-img-element
  return visible && !failed ? <img className={className} src={visible} alt={alt} onError={() => setFailed(true)} /> : <div className={"used-no-photo " + (className ?? "")}><span aria-hidden="true">▧</span><small>{fromMarket&&!failed?"Cargando foto…":"Sin foto"}</small></div>;
}
async function compressPhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024) throw new Error("Elegí una imagen JPG, PNG o WebP de hasta 15 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * ratio)); canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d"); if (!context) throw new Error("No se pudo procesar la foto.");
    context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .72);
  } finally { bitmap.close(); }
}
function Popup({ children, title, onClose }: { children: React.ReactNode; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { d?.close(); }; }, []);
  return <dialog ref={ref} className="used-dialog" onCancel={(event) => { event.preventDefault(); onClose(); }} aria-label={title}>
    <header><h2>{title}</h2><button className="used-close" type="button" onClick={onClose} aria-label="Cerrar">×</button></header>{children}
  </dialog>;
}
function PublishForm({ item, onSave, onClose }: { item?: UsedPrinter; onSave: (item: UsedPrinter) => Promise<void>; onClose: () => void }) {
  const [photos, setPhotos] = useState(item?.photos ?? []);
  const listingId = useRef(item?.id ?? "");
  const [areas, setAreas] = useState<PostalArea[]>(item?.areas ?? []);
  const [contactMethod, setContactMethod] = useState(item?.contact?.method ?? "whatsapp");
  const [warranty, setWarranty] = useState(Boolean(item?.warranty));
  const [saving, setSaving] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setLoading(true); setError("");
    try { const added = await Promise.all(Array.from(files).map(compressPhoto)); setPhotos(prev => [...prev, ...added]); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo cargar la foto."); }
    finally { setLoading(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const price = Number(value("price"));
    if (!value("brand") || !value("model") || !value("description") || !Number.isFinite(price) || price <= 0) { setError("Completá los datos obligatorios con valores válidos."); return; }
    if (!areas.length) { setError("Agregá al menos una localidad de entrega."); return; }
    if (!photos.length) { setError("Cargá al menos una foto de la impresora."); return; }
    const contact = validateSellerContact(contactMethod, value("contact"));
    if (!consent) { setError("Confirmá que el contacto y las fotos pueden publicarse."); return; }
    if (!contact) { setError("Ingresá un contacto válido (WhatsApp con código de país o correo)."); return; }
    if (warranty && (!value("warrantyUntil") || value("warrantyUntil") < new Date().toLocaleDateString("sv-SE"))) { setError("Ingresá una fecha de garantía vigente."); return; }
    setSaving(true);
    try {
      listingId.current ||= crypto.randomUUID();
      await onSave({ id: listingId.current, brand: value("brand"), model: value("model"), price, city: areas[0].label, areas, contact, warranty, warrantyUntil: warranty ? value("warrantyUntil") : undefined, condition: value("condition") as PrinterCondition, type: value("type") as UsedPrinter["type"], hours: value("hours"), age: value("age"), description: value("description"), accessories: value("accessories"), modifications: value("modifications"), faults: value("faults"), maintenance: value("maintenance"), photos, createdAt: item?.createdAt ?? Date.now(), sold: item?.sold });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar la publicación."); } finally { setSaving(false); }
  }
  return <Popup title={item ? "Editar publicación" : "Publicá tu impresora"} onClose={onClose}>
    <form className="used-form" onSubmit={submit}>
      <p className="used-muted">La publicación quedará pendiente de aprobación antes de ser visible para todos. No incluyas domicilios, rostros ni información privada en las fotos o la descripción.</p>
      <div className="used-form-grid">
        <label>Marca<input name="brand" placeholder="Ej. Creality" defaultValue={item?.brand} maxLength={60} required /></label>
        <label>Modelo<input name="model" placeholder="Ej. Ender 3 V2" defaultValue={item?.model} maxLength={90} required /></label>
        <label>Precio en pesos ($)<input name="price" type="number" min="1" max="999999999" step="1" defaultValue={item?.price} required /></label>
        <label>Tecnología<select name="type" defaultValue={item?.type ?? "FDM"}><option>FDM</option><option>Resina</option></select></label>
        <label>Estado<select name="condition" defaultValue={item?.condition ?? "Buen estado"}>{usedPrinterConditions.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Horas de impresión<input name="hours" type="number" min="0" max="100000" defaultValue={item?.hours} placeholder="Opcional" /></label>
        <label>Antigüedad<input name="age" maxLength={60} defaultValue={item?.age} placeholder="Ej. 1 año" /></label>
        <div className="used-warranty"><label className="used-check"><input type="checkbox" checked={warranty} onChange={e => setWarranty(e.target.checked)} /> En garantía</label>{warranty && <label>Válida hasta<input name="warrantyUntil" type="date" min={new Date().toLocaleDateString("sv-SE")} defaultValue={item?.warrantyUntil} required /></label>}</div>
      </div>
      <PostalFields areas={areas} onChange={setAreas} />
      <div className="used-form-grid">
        <label>Medio de contacto *<select value={contactMethod} onChange={e => setContactMethod(e.target.value as "whatsapp" | "email")}><option value="whatsapp">WhatsApp</option><option value="email">Correo electrónico</option></select></label>
        <label>{contactMethod === "whatsapp" ? "Número con código de país *" : "Correo electrónico *"}<input key={contactMethod} name="contact" type={contactMethod === "email" ? "email" : "tel"} placeholder={contactMethod === "whatsapp" ? "+54 9 …" : "contacto@ejemplo.com"} defaultValue={item?.contact?.method === contactMethod ? item.contact.value : ""} required maxLength={254} /></label>
      </div>
      <p className="used-muted used-small">Usá un contacto comercial autorizado o de un adulto responsable. Ese contacto será público solo después de la aprobación; no uses un número personal.</p>
      <label>Descripción<textarea name="description" rows={3} maxLength={1500} defaultValue={item?.description} required /></label>
      <div className="used-form-grid">
        <label>Accesorios incluidos<textarea name="accessories" maxLength={400} rows={2} defaultValue={item?.accessories} /></label>
        <label>Modificaciones<textarea name="modifications" maxLength={400} rows={2} defaultValue={item?.modifications} /></label>
        <label>Fallas conocidas<textarea name="faults" maxLength={400} rows={2} defaultValue={item?.faults} /></label>
        <label>Último mantenimiento<input name="maintenance" maxLength={100} defaultValue={item?.maintenance} /></label>
      </div>
      <label>Fotos (mínimo 1)<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={loading || saving} onChange={event => { void upload(event.target.files); event.target.value = ""; }} /></label>
      <div className="used-photo-previews">{photos.map((src, i) => <div key={i}><Photo src={src} alt={"Foto " + (i + 1)} /><button type="button" onClick={() => setPhotos(prev => prev.filter((_, index) => index !== i))}>Quitar</button></div>)}</div>
      <label className="used-check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required /> Confirmo que tengo autorización para publicar las fotos y el contacto comercial o de un adulto responsable.</label>
      {error && <p className="used-error" role="alert">{error}</p>}
      <button className="used-primary" disabled={loading || saving} type="submit">{loading ? "Procesando fotos…" : saving ? "Guardando…" : item ? "Guardar cambios" : "Enviar a revisión"}</button>
    </form>
  </Popup>;
}

export function UsedPrinterMarketplace({ demoImages, storeMenuGroups, initialQuery = "", initialPublish = false }: { demoImages: Record<string, string>; storeMenuGroups: HeaderStoreGroup[]; initialQuery?: string; initialPublish?: boolean }) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => emptyStorage);
  const storage = useMemo(() => readStorage(raw), [raw]);
  const dark = useSyncExternalStore(subscribe, getTheme, () => true);
  const router = useRouter();
  const [isStoreMenuOpen, setIsStoreMenuOpen] = useState(false);
  const savedCount = useSyncExternalStore(subscribe, () => { try { const saved = JSON.parse(localStorage.getItem("filtrar-3d-saved-products") ?? "[]"); return Array.isArray(saved) ? saved.length : 0; } catch { return 0; } }, () => 0);
  const [message, setMessage] = useState("");
  const [shared, setShared] = useState<UsedPrinter[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [marketState, setMarketState] = useState<"loading"|"ready"|"error">("loading");
  async function refreshMarket() { const data=await fetchMarket(); setShared(data.listings); setOwnedIds(data.ownedIds); setMarketState("ready"); }
  useEffect(() => {
    let active=true;
    const load=()=>void fetchMarket().then(data=>{if(active){setShared(data.listings);setOwnedIds(data.ownedIds);setMarketState("ready");}}).catch(()=>{if(active)setMarketState("error");});
    load(); const interval=window.setInterval(load,30000); window.addEventListener("focus",load);
    return ()=>{active=false;clearInterval(interval);window.removeEventListener("focus",load);};
  },[]);
  const [storedPhotos, setStoredPhotos] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let cancelled = false;
    void Promise.all(storage.listings.filter(item => item.photoStore).map(async item => [item.id, await getPhotos(item.id)] as const)).then(entries => { if (!cancelled) setStoredPhotos(Object.fromEntries(entries)); }).catch(() => { if (!cancelled) setMessage("No se pudieron recuperar algunas fotos locales."); });
    return () => { cancelled = true; };
  }, [storage.listings]);
  const [query, setQuery] = useState(initialQuery);
  const [origin, setOrigin] = useState("");
  const [radius, setRadius] = useState(25);
  const [brand, setBrand] = useState("");
  const [condition, setCondition] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [sort, setSort] = useState("recent");
  const [tab, setTab] = useState("all");
  const [showDemo, setShowDemo] = useState(false);
  const [view, setView] = useState("grid");
  const [form, setForm] = useState<UsedPrinter | "new" | null>(initialPublish ? "new" : null);
  const [selected, setSelected] = useState<UsedPrinter | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const examples = useMemo(() => demos(demoImages), [demoImages]);
  const localDrafts = useMemo(() => storage.listings.filter(item=>!shared.some(p=>p.id===item.id)).map(item => item.photoStore ? {...item, photos: storedPhotos[item.id] ?? item.photos} : item), [storage.listings,storedPhotos,shared]);
  const all = useMemo(() => [...shared.filter(item=>tab==="mine"||item.moderationStatus==="approved"), ...(tab === "mine" ? localDrafts : []), ...(showDemo ? examples : [])], [shared,localDrafts,tab,examples,showDemo]);
  const owns = (item: UsedPrinter) => ownedIds.includes(item.id) || localDrafts.some(p=>p.id===item.id);
  const brands = useMemo(() => [...new Set(all.map(p => p.brand))].sort(), [all]);
  const filtered = useMemo(() => {
    return all.filter(p => {
      const distance = listingDistance(p, origin);
      return (tab === "mine" ? ownedIds.includes(p.id) || localDrafts.some(d=>d.id===p.id) : !p.sold)
        && (tab !== "favorites" || storage.favorites.includes(p.id))
        && (!query || (p.brand + " " + p.model + " " + p.description).toLowerCase().includes(query.trim().toLowerCase()))
        && (!brand || p.brand === brand) && (!condition || p.condition === condition)
        && (!minPrice || p.price >= Number(minPrice)) && (!maxPrice || p.price <= Number(maxPrice))
        && (!origin || !radius || (distance !== null && distance <= radius));
    }).sort((a,b) => sort === "price-asc" ? a.price-b.price : sort === "price-desc" ? b.price-a.price : sort === "distance" && origin ? (listingDistance(a, origin) ?? Infinity) - (listingDistance(b, origin) ?? Infinity) : b.createdAt - a.createdAt);
  }, [all, tab, ownedIds, localDrafts, storage.favorites, query, brand, condition, minPrice, maxPrice, origin, radius, sort]);
  const selectListing = useMemo(() => (item: UsedPrinter) => { setActivePhoto(0); setSelected(item); }, []);
  function resetFilters() { setQuery(""); setOrigin(""); setRadius(25); setBrand(""); setCondition(""); setMinPrice(""); setMaxPrice(""); setSort("recent"); }
  function update(data: Storage, success: string) { try { writeStorage(data); setMessage(success); return true; } catch { setMessage("No se pudo guardar. Revisá el espacio disponible en el navegador."); return false; } }
  function toggleFavorite(id: string) { update({ ...storage, favorites: storage.favorites.includes(id) ? storage.favorites.filter(v => v !== id) : [...storage.favorites, id] }, "Favoritos actualizados."); }
  async function save(item: UsedPrinter) {
    await saveMarket(item);
    try { writeStorage({...readStorage(snapshot()), listings:readStorage(snapshot()).listings.filter(p=>p.id!==item.id)}); await putPhotos(item.id,null); } catch { /* the shared publication has already been saved */ }
    try { await refreshMarket(); } catch { setMarketState("error"); }
    setTab("mine"); resetFilters(); setMessage("Publicación enviada a revisión. Aparecerá en el mercado después de ser aprobada.");
  }
  async function deleteListing(item: UsedPrinter) {
    if (!window.confirm("¿Eliminar esta publicación?")) return;
    try { if (ownedIds.includes(item.id)) { await deleteMarket(item.id); await refreshMarket(); } else { writeStorage({...storage,listings:storage.listings.filter(p=>p.id!==item.id)}); await putPhotos(item.id,null); } setSelected(null); setMessage("Publicación eliminada."); } catch(e) { setMessage(e instanceof Error ? e.message : "No se pudo eliminar."); }
  }
  async function toggleSold(item: UsedPrinter) { try { await soldMarket(item.id,!item.sold); await refreshMarket(); setSelected(null); setMessage(item.sold?"Publicación reactivada.":"Marcada como vendida."); } catch(e) { setMessage(e instanceof Error ? e.message : "No se pudo cambiar el estado."); } }
  return <main className={"app-shell used-shell " + (dark ? "theme-dark" : "theme-light")}>
    <SiteHeader marketplace isDark={dark} toggleTheme={() => { localStorage.setItem("filtrar-3d-theme", dark ? "light" : "dark"); window.dispatchEvent(new Event("filtrar-3d-theme-change")); }} isStoreMenuOpen={isStoreMenuOpen} setIsStoreMenuOpen={setIsStoreMenuOpen} isSavedPanelOpen={false} savedCount={savedCount} onSaved={() => router.push("/?guardados=1")} onContact={kind => router.push("/?contacto=" + kind)} onStore={store => router.push("/?tienda=" + encodeURIComponent(store) + "#comparador")} storeMenuGroups={storeMenuGroups} />
    <div className="used-content">
      <section className="used-hero"><div><p className="used-kicker">Mercado de segunda mano</p><h1>Impresoras 3D usadas</h1><p>Encontrá impresoras cerca tuyo o dale una segunda vida a la tuya.</p></div><button className="used-primary" onClick={() => setForm("new")}>＋ Publicar impresora</button></section>
      <div className="used-tabs" role="group" aria-label="Publicaciones">{[["all","Explorar"],["favorites","Favoritos"],["mine","Mis publicaciones"]].map(([id, label]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); resetFilters(); }}>{label}{id === "mine" ? " (" + (ownedIds.length + localDrafts.length) + ")" : ""}</button>)}</div>
      <div className="used-layout">
        <aside className="used-filters"><div className="used-filter-heading"><h2>Filtros</h2><button onClick={resetFilters} className="used-link">Limpiar</button></div>
          <label>Localidad de búsqueda<select value={origin} onChange={e => { setOrigin(e.target.value); setSort(e.target.value ? "distance" : "recent"); }}><option value="">Toda Argentina</option><CityOptions /></select></label>
          <label>Radio de búsqueda<select value={radius} disabled={!origin} onChange={e => setRadius(Number(e.target.value))}>{[5,10,25,50,100,200,0].map(n => <option value={n} key={n}>{n ? n + " km" : "Sin límite"}</option>)}</select></label>
          <p className="used-muted used-small">Distancia aproximada entre localidades. No se usa tu domicilio ni GPS.</p>
          <label>Marca<select value={brand} onChange={e => setBrand(e.target.value)}><option value="">Todas las marcas</option>{brands.map(b => <option key={b}>{b}</option>)}</select></label>
          <label>Estado<select value={condition} onChange={e => setCondition(e.target.value)}><option value="">Todos los estados</option>{usedPrinterConditions.map(c => <option key={c}>{c}</option>)}</select></label>
          <fieldset><legend>Precio (ARS)</legend><div className="used-price-range"><input aria-label="Precio mínimo" type="number" placeholder="Desde" min="0" value={minPrice} onChange={e => setMinPrice(e.target.value)} /><input aria-label="Precio máximo" type="number" placeholder="Hasta" min="0" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} /></div></fieldset>
          <label className="used-check"><input type="checkbox" checked={showDemo} onChange={e => setShowDemo(e.target.checked)} /> Mostrar ejemplos ficticios</label>
        </aside>
        <section className="used-results" aria-label="Resultados">
          <input className="used-search" type="search" aria-label="Buscar impresora" placeholder="Buscar marca o modelo…" value={query} onChange={e => setQuery(e.target.value)} />
          <div className="used-toolbar"><strong>{filtered.length} {filtered.length === 1 ? "publicación" : "publicaciones"}</strong><div className="used-toolbar-actions"><select aria-label="Ordenar resultados" value={sort} onChange={e => setSort(e.target.value)}><option value="recent">Más recientes</option><option value="distance" disabled={!origin}>Más cercanas</option><option value="price-asc">Menor precio</option><option value="price-desc">Mayor precio</option></select><div className="used-view"><button aria-pressed={view === "grid"} onClick={() => setView("grid")}>Lista</button><button aria-pressed={view === "map"} onClick={() => setView("map")}>Mapa</button></div></div></div>
          {marketState === "loading" && <p role="status" className="used-status">Cargando publicaciones…</p>}
          {marketState === "error" && <p role="alert" className="used-error">El mercado compartido no está disponible. <button className="used-link" onClick={()=>void refreshMarket().catch(()=>setMarketState("error"))}>Reintentar</button></p>}
          {message && <p role="status" className="used-status">{message}</p>}
          {view === "map" && <><MarketMap listings={filtered} origin={origin} radius={radius} onSelect={selectListing} /><p className="used-muted used-small">Los marcadores indican el centro de cada localidad, no direcciones particulares.</p></>}
          {filtered.length ? <div className="used-grid">{filtered.map(item => {
            const distance = listingDistance(item, origin);
            return <article className="used-card" key={item.id}>
              <div className="used-card-photo"><button className="used-image-button" onClick={() => selectListing(item)} aria-label={"Ver " + item.brand + " " + item.model}><Photo key={item.photos[0]} src={item.photos[0]} alt={item.brand + " " + item.model} /></button><span className="used-card-badge">{item.demo ? "Ejemplo ficticio" : localDrafts.some(d=>d.id===item.id) ? "Borrador local" : item.moderationStatus==="pending" ? "Pendiente de aprobación" : item.moderationStatus==="rejected" ? "Rechazada" : item.sold ? "Vendida" : item.condition}</span><button className="used-favorite" aria-label={storage.favorites.includes(item.id) ? "Quitar de favoritos" : "Guardar en favoritos"} aria-pressed={storage.favorites.includes(item.id)} onClick={() => toggleFavorite(item.id)}>{storage.favorites.includes(item.id) ? "♥" : "♡"}</button></div>
              <div className="used-card-body"><p className="used-muted used-small">{item.type} · {item.condition}</p><button className="used-card-title" onClick={() => selectListing(item)}>{item.brand} {item.model}</button><strong className="used-card-price">{formatARS(item.price)}</strong><p className="used-location">⌖ {listingAreas(item).map(area => area.label).join(" · ")}{distance !== null && <span> · {distance < 1 ? "Misma localidad" : "≈ " + Math.round(distance) + " km"}</span>}</p>{item.warranty && item.warrantyUntil && item.warrantyUntil >= new Date().toLocaleDateString("sv-SE") && <span className="used-warranty-badge">En garantía</span>}{item.hours && <p className="used-muted used-small">{item.hours} h de impresión</p>}<button className="used-secondary used-card-detail" onClick={() => selectListing(item)}>Ver detalles</button></div>
            </article>;
          })}</div> : <div className="used-empty"><h2>{tab === "mine" ? "Todavía no tenés publicaciones" : "No encontramos impresoras"}</h2><p>{tab === "mine" ? "Publicá una impresora para ofrecerla a otros usuarios." : "Probá ampliar la distancia o cambiar los filtros."}</p><button className="used-primary" onClick={tab === "mine" ? () => setForm("new") : resetFilters}>{tab === "mine" ? "Publicar impresora" : "Limpiar filtros"}</button></div>}
          <p className="used-muted used-small">Las publicaciones aparecen públicamente tras la aprobación. Tus favoritos y el permiso de edición se conservan en este navegador; los borradores anteriores solo se publican cuando los confirmás.</p>
        </section>
      </div>
    </div>
    {form && <PublishForm item={form === "new" ? undefined : form} onSave={save} onClose={() => setForm(null)} />}
    {selected && <Popup title={selected.brand + " " + selected.model} onClose={() => setSelected(null)}>
      <div className="used-detail"><Photo key={selected.photos[activePhoto]} src={selected.photos[activePhoto]} alt={selected.brand + " " + selected.model} className="used-detail-photo" />
        {selected.photos.length > 1 && <div className="used-photo-previews">{selected.photos.map((src,i) => <button key={i} aria-pressed={i === activePhoto} onClick={() => setActivePhoto(i)}><Photo src={src} alt={"Ver foto " + (i + 1)} /></button>)}</div>}
        <strong className="used-detail-price">{formatARS(selected.price)}</strong><p className="used-muted">{listingAreas(selected).map(area => area.label).join(" · ")} · {selected.condition} · {selected.type}</p>
        {selected.moderationStatus==="pending"&&<p className="used-status">Pendiente de aprobación. Todavía no es visible para otros visitantes.</p>}
        {selected.moderationStatus==="rejected"&&<p className="used-status">Publicación rechazada. Podés corregirla y enviarla a revisión nuevamente.</p>}
        {selected.demo && <p className="used-status">Ejemplo ficticio; imagen de referencia del catálogo, no de una impresora en venta.</p>}
        <p>{selected.description}</p><dl className="used-detail-data">{[["Horas de impresión",selected.hours],["Antigüedad",selected.age],["Garantía",selected.warranty && selected.warrantyUntil ? (selected.warrantyUntil >= new Date().toLocaleDateString("sv-SE") ? "Hasta " : "Vencida el ") + selected.warrantyUntil : "Sin garantía informada"],["Accesorios",selected.accessories],["Modificaciones",selected.modifications],["Fallas conocidas",selected.faults],["Último mantenimiento",selected.maintenance]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Sin informar"}</dd></div>)}</dl>
        {!selected.demo && !selected.sold && selected.moderationStatus==="approved" && !localDrafts.some(d=>d.id===selected.id) && sellerContactUrl(selected.contact) && <a className="used-primary" href={sellerContactUrl(selected.contact)!} target={selected.contact?.method === "whatsapp" ? "_blank" : undefined} rel="noopener noreferrer">Contactar por {selected.contact?.method === "whatsapp" ? "WhatsApp" : "correo electrónico"}</a>}
        <Link className="used-primary" href={"/?q=" + encodeURIComponent(selected.brand + " " + selected.model)}>Comparar con modelos nuevos</Link>
        {!selected.demo && owns(selected) && <div className="used-detail-actions"><button className="used-secondary" onClick={() => { setForm(selected); setSelected(null); }}>{localDrafts.some(d=>d.id===selected.id)?"Publicar borrador":"Editar"}</button>{ownedIds.includes(selected.id) && selected.moderationStatus==="approved" && <button className="used-secondary" onClick={() => void toggleSold(selected)}>{selected.sold ? "Reactivar" : "Marcar vendida"}</button>}<button className="used-secondary used-danger" onClick={() => deleteListing(selected)}>Eliminar</button></div>}
      </div>
    </Popup>}
  </main>;
}
