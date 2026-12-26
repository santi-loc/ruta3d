"use client";

import Link from "next/link";
import { Ruta3DMark } from "./ruta-3d-mark";
import { outboundStoreUrl } from "@/lib/outbound-links";
import type { ReactNode, Dispatch, SetStateAction } from "react";
export type HeaderStoreGroup = { label: string; stores: { name: string; summary: string; url: string }[] };
function BookmarkIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4.8c0-1 .8-1.8 1.8-1.8h6.4c1 0 1.8.8 1.8 1.8v15.4L12 17l-5 3.2V4.8Z" fill={filled ? "currentColor" : "none"} />
    </svg>
  );
}

export function SiteHeader({ isDark, toggleTheme, isStoreMenuOpen, setIsStoreMenuOpen, isSavedPanelOpen, savedCount, onSaved, onContact, onStore, storeMenuGroups, marketplace = false, children }: {
  isDark: boolean; toggleTheme: () => void; isStoreMenuOpen: boolean; setIsStoreMenuOpen: Dispatch<SetStateAction<boolean>>;
  isSavedPanelOpen: boolean; savedCount: number; onSaved: () => void; onContact: (kind: "recommendation" | "store") => void;
  onStore: (store: string) => void; storeMenuGroups: HeaderStoreGroup[]; marketplace?: boolean; children?: ReactNode;
}) {
  const homeHref = marketplace ? "/" : "";
  return (
      <header className="site-header">
        <div className="site-header-main">
          <a className="header-coffee-link" href={homeHref + "#cafecito"} aria-label="Invitame un cafecito">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" /><path d="M17 10h1a3 3 0 0 1 0 6h-1M7 4v2M11 3v3M15 4v2" /></svg>
            <span>Invitame un cafecito</span>
          </a>
          <a className="site-header-brand" href={homeHref + "#inicio"} aria-label="Ruta 3D, inicio">
            <Ruta3DMark className="site-header-mark" />
          </a>
          <div className="site-header-actions">
            <button
              type="button"
              className="saved-products-trigger"
              onClick={onSaved}
              aria-expanded={isSavedPanelOpen}
              aria-controls="saved-products-panel"
            >
              <BookmarkIcon filled={savedCount > 0} />
              <span>Guardados</span>
              {savedCount ? <b>{savedCount}</b> : null}
            </button>
            <button type="button" className="header-contact" onClick={() => onContact("recommendation")}>Contacto</button>
            <button
              type="button"
              className="theme-switch"
              onClick={toggleTheme}
              aria-label={`Cambiar a tema ${isDark ? "claro" : "oscuro"}`}
              aria-pressed={isDark}
            >
              {isDark ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 15.4A8.7 8.7 0 0 1 8.6 3.6 8.7 8.7 0 1 0 20.4 15.4Z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
              )}
              <span className="theme-switch-label">{isDark ? "Oscuro" : "Claro"}</span>
            </button>
          </div>
        </div>
        <nav className="site-header-nav" aria-label="Navegación principal">
          <div className={`site-nav-dropdown ${isStoreMenuOpen ? "open" : ""}`}>
            <button type="button" aria-expanded={isStoreMenuOpen} aria-controls="store-menu" onClick={() => setIsStoreMenuOpen((open) => !open)} onKeyDown={(event) => { if (event.key === "Escape") setIsStoreMenuOpen(false); }}>Tiendas <span aria-hidden="true">⌄</span></button>
            <div id="store-menu" className="site-nav-dropdown-menu" aria-label="Lista de tiendas">
              {storeMenuGroups.map((group) => (
                <section className={`store-menu-group ${group.label === "Online" ? "is-online" : ""}`} key={group.label} aria-label={`Tiendas: ${group.label}`}>
                  <h3>{group.label}</h3>
                  <div className="store-menu-items">
                    {group.stores.map((store) => (
                      <div className="store-menu-row" key={store.name}>
                        <button type="button" onClick={() => onStore(store.name)}>
                          <span>{store.name}</span>
                          <small>{store.summary}</small>
                        </button>
                        <a className="store-menu-visit" href={outboundStoreUrl({ store: store.name, url: store.url, source: "store-menu" })} target="_blank" rel="noreferrer" aria-label={`Visitar tienda original de ${store.name}`}>
                          Visitar
                        </a>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
          <a href={homeHref + "#como-funciona"} onClick={() => setIsStoreMenuOpen(false)}>Cómo funciona</a>
          <a href={homeHref + "#mapa-tiendas"} onClick={() => setIsStoreMenuOpen(false)}>Mapa</a>
          <a href={homeHref + "#canje-impresoras"} onClick={() => setIsStoreMenuOpen(false)}>Canje</a>
          <Link href="/impresoras-usadas" aria-current={marketplace ? "page" : undefined} onClick={() => setIsStoreMenuOpen(false)}>Impresoras usadas</Link>
          <a className="printer-guide-trigger" href="/que-impresora-compro" onClick={() => setIsStoreMenuOpen(false)}>¿Qué impresora compro?</a>
          <button type="button" className="nav-link-button" onClick={() => onContact("store")}>Sumá tu tienda</button>
        </nav>
        {children}
      </header>
  );
}
