"use client";
import { useEffect, useState } from "react";
import { cityFor, normalizePostalCode, usedPrinterCities, type PostalArea } from "@/lib/used-printers";

const MANUAL_OPTION = "__manual__";

export function PostalFields({ areas, onChange }: { areas: PostalArea[]; onChange: (areas: PostalArea[]) => void }) {
  const [input, setInput] = useState("");
  const [options, setOptions] = useState<PostalArea[]>([]);
  const [chosen, setChosen] = useState("");
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  const [loading, setLoading] = useState(false);
  const code = normalizePostalCode(input);
  useEffect(() => {
    if (!code) return;
    const abort = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true); setOptions([]); setChosen(""); setStatus(""); setManual("");
      try {
        const response = await fetch("/api/codigo-postal?cp=" + code, { signal: abort.signal });
        const data = await response.json() as { areas: PostalArea[]; error?: string };
        if (abort.signal.aborted) return;
        const found = Array.isArray(data.areas) ? data.areas : [];
        setOptions(found); setChosen(found.length === 1 ? found[0].label : "");
        if (!found.length) setStatus(data.error ?? "Ese código no figura en nuestra base de referencia. Podés agregar la localidad manualmente.");
        else if (found.length > 1) setStatus("Este código tiene varias localidades. Elegí la correcta o indicá otra.");
        else if (found[0]?.label === "CABA") setStatus("Código encontrado en CABA. Podés indicar el barrio manualmente.");
      } catch {
        if (!abort.signal.aborted) {
          setOptions([]); setChosen("");
          setStatus("La consulta no respondió. Podés agregar la localidad manualmente.");
        }
      } finally { if (!abort.signal.aborted) setLoading(false); }
    }, 300);
    return () => { clearTimeout(timeout); abort.abort(); };
  }, [code]);
  function clearInput() { setInput(""); setOptions([]); setChosen(""); setManual(""); setStatus(""); setLoading(false); }
  function add() {
    if (!code) return;
    const area = options.find(option => option.label === chosen);
    const manualCity = cityFor(manual.trim());
    const caba = options.find(option => option.label === "CABA");
    const next = area ?? (manualCity ? { code, label: manualCity.label, lat: manualCity.lat, lng: manualCity.lng } : manual.trim() ? { code, label: manual.trim(), ...(caba ? { lat: caba.lat, lng: caba.lng } : {}) } : null);
    if (!next || next.code !== code || areas.some(item => item.code === next.code && item.label === next.label)) return;
    onChange([...areas, next]); clearInput();
  }
  return <fieldset className="used-postal">
    <legend>Localidades de entrega *</legend>
    <div className="used-form-grid">
      <label>Código postal<input value={input} onChange={e => { const next = e.target.value; setInput(next); if (normalizePostalCode(next) !== code) { setOptions([]); setChosen(""); setManual(""); setStatus(""); setLoading(false); } }} placeholder="Ej. 1642" autoComplete="off" maxLength={16} /></label>
      {code && options.length > 0 ? <label>Barrio o localidad<select value={chosen} onChange={e => { setChosen(e.target.value); setManual(""); }}><option value="" disabled>Elegí tu localidad</option>{options.map(area => <option key={area.label}>{area.label}</option>)}<option value={MANUAL_OPTION}>Otra localidad / barrio</option></select></label> : <label>Barrio o localidad<input value={manual} onChange={e => setManual(e.target.value)} disabled={!code || loading} list="used-city-fallback" placeholder={loading ? "Buscando…" : "Se completa automáticamente"} maxLength={100}/></label>}
      {chosen === MANUAL_OPTION && <label>Indicá la localidad o barrio<input value={manual} onChange={e => setManual(e.target.value)} list="used-city-fallback" placeholder="Ej. barrio y provincia" maxLength={100} /></label>}
      <datalist id="used-city-fallback">{usedPrinterCities.map(city => <option key={city.label} value={city.label}/>)}</datalist>
    </div>
    <p className="used-muted used-small">{loading ? "Buscando localidad…" : status || "Ingresá un CP y agregá todas las zonas donde podrías entregar. Solo se consulta la zona de 4 dígitos, no el domicilio."}</p>
    <button type="button" className="used-secondary" disabled={!code || loading || ((!chosen || chosen === MANUAL_OPTION) && !manual.trim())} onClick={add}>＋ Agregar localidad</button>
    {areas.length > 0 && <div className="used-postal-tags">{areas.map((area, i) => <div key={area.code + area.label}><span>{area.label}{area.code ? " · CP " + area.code : ""}</span><button type="button" aria-label={"Quitar " + area.label} onClick={() => onChange(areas.filter((_, j) => i !== j))}>×</button></div>)}</div>}
  </fieldset>;
}
