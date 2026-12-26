"use client";
import { useEffect, useRef } from "react";
import { cityFor, formatARS, listingAreas, type PostalArea, type UsedPrinter } from "@/lib/used-printers";

export function MarketMap({ listings, origin, radius, onSelect }: { listings: UsedPrinter[]; origin: string; radius: number; onSelect: (listing: UsedPrinter) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import("leaflet").then(L => {
      if (disposed || !root.current) return;
      const center = cityFor(origin);
      const map = L.map(root.current, { scrollWheelZoom: false }).setView(center ? [center.lat, center.lng] : [-38.4, -63.6], center ? 10 : 4);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }).addTo(map);
      const bounds = L.latLngBounds([]);
      if (center && radius) {
        const circle = L.circle([center.lat, center.lng], { radius: radius * 1000, color: "#16a234", fillOpacity: .07 }).addTo(map);
        bounds.extend(circle.getBounds());
      }
      const groups = new Map<string, { area: PostalArea; items: UsedPrinter[] }>();
      listings.forEach(item => listingAreas(item).forEach(area => {
        if (typeof area.lat !== "number" || typeof area.lng !== "number") return;
        const key = area.label + ":" + area.lat + ":" + area.lng;
        const group = groups.get(key);
        if (group) { if (!group.items.some(p => p.id === item.id)) group.items.push(item); }
        else groups.set(key, { area, items: [item] });
      }));
      groups.forEach(({ items, area }) => {
        const city = area.label;
        const location = area;
        if (typeof location.lat !== "number" || typeof location.lng !== "number") return;
        const point: [number, number] = [location.lat, location.lng];
        bounds.extend(point);
        const popup = document.createElement("div");
        const heading = document.createElement("strong"); heading.textContent = city; popup.append(heading);
        items.forEach(item => {
          const button = document.createElement("button"); button.type = "button"; button.className = "used-map-popup-button";
          button.textContent = item.brand + " " + item.model + " · " + formatARS(item.price) + (item.demo ? " (Ejemplo)" : "");
          button.onclick = () => onSelect(item); popup.append(button);
        });
        L.marker(point, { icon: L.divIcon({ className: "used-map-pin", html: String(items.length), iconSize: [32, 32], iconAnchor: [16, 16] }) }).bindPopup(popup).addTo(map);
      });
      if (bounds.isValid()) map.fitBounds(bounds.pad(.15), { maxZoom: 12 });
      cleanup = () => map.remove();
    });
    return () => { disposed = true; cleanup?.(); };
  }, [listings, origin, radius, onSelect]);
  return <div className="used-map" ref={root} aria-label="Mapa de publicaciones por localidad" />;
}
