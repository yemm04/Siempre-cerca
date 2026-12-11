/**
 * location-picker.js - Selector de ubicación estilo "mover el mapa bajo un pin fijo".
 * Mientras arrastras, el pin se levanta; al soltar y quedarse quieto, se fija el punto
 * y se rellena la dirección automáticamente (geocodificación inversa en el servidor).
 */
import { initLeafletMap } from './map.js';
import { get } from '../adapters/http/client.js';

const SETTLE_MS = 450;

/**
 * @param {string} mapId        id del div del mapa
 * @param {HTMLElement} box     contenedor con el pin (.pin-fixed) y la sombra
 * @param {object} o            { center:[lat,lng], zoom, onChange({lat,lng}), onAddress(texto), onStatus('moving'|'searching'|'done'|'fail') }
 */
export function mountLocationPicker(mapId, box, o) {
  const map = initLeafletMap(mapId, { center: o.center, zoom: o.zoom || 16 });
  if (!map) return null;
  let timer = null;
  let seq = 0;
  let skipFirst = !!o.skipInitialLookup;

  const lift = (on) => box.classList.toggle('lifting', on);
  const settle = async () => {
    const c = map.getCenter();
    o.onChange?.({ lat: c.lat, lng: c.lng });
    lift(false);
    if (skipFirst) { skipFirst = false; return; }
    const mine = ++seq;
    o.onStatus?.('searching');
    try {
      const r = await get('/geo/reverse', { lat: c.lat.toFixed(6), lng: c.lng.toFixed(6) });
      if (mine !== seq) return;           // el usuario ya movió el mapa otra vez
      if (r.address) { o.onAddress?.(r.address); o.onStatus?.('done'); }
      else o.onStatus?.('fail');
    } catch { if (mine === seq) o.onStatus?.('fail'); }
  };
  const moving = () => { clearTimeout(timer); seq++; lift(true); o.onStatus?.('moving'); };

  map.on('movestart', moving);
  map.on('move', () => { const c = map.getCenter(); o.onChange?.({ lat: c.lat, lng: c.lng }); });
  map.on('moveend', () => { clearTimeout(timer); timer = setTimeout(settle, SETTLE_MS); });
  setTimeout(() => map.invalidateSize(), 150);
  if ('ResizeObserver' in window) new ResizeObserver(() => map.invalidateSize()).observe(box);
  // primera lectura al abrir (si no hay dirección escrita)
  if (!skipFirst) timer = setTimeout(settle, 600);
  return map;
}
