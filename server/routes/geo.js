// Dirección a partir de un punto del mapa (geocodificación inversa con Nominatim/OpenStreetMap, gratis).
// Se hace desde el servidor: Nominatim exige un User-Agent propio, pide máx. 1 consulta por segundo y conviene guardar resultados.
import { add } from '../lib/http.js';
import * as v from '../lib/validate.js';

const cache = new Map();          // "lat,lng" (4 decimales ≈ 11 m) → texto
let chain = Promise.resolve();    // cola: una consulta por segundo como máximo
let lastAt = 0;

function short(a = {}) {
  const road = a.road || a.pedestrian || a.footway || a.path || a.cycleway || '';
  const street = [road, a.house_number].filter(Boolean).join(' ');
  const area = a.suburb || a.neighbourhood || a.city_district || a.quarter || a.village || a.town || a.city || '';
  const place = a.amenity || a.leisure || a.tourism || a.shop || '';
  const parts = [street || place, area].filter(Boolean);
  if (parts.length === 2 && parts[0] === parts[1]) parts.pop();
  return parts.join(', ').slice(0, 150);
}

function lookup(lat, lng) {
  const run = async () => {
    const wait = lastAt + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=es&lat=${lat}&lon=${lng}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'SiempreCerca/2.0 (proyecto academico; Lima, Peru)' }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`nominatim ${r.status}`);
    const j = await r.json();
    return short(j.address) || String(j.display_name || '').split(',').slice(0, 2).join(',').trim();
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

add('GET', '/api/geo/reverse', async ({ query: q }) => {
  const { lat, lng } = v.coords(q.lat, q.lng);
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (cache.has(key)) return { address: cache.get(key) };
  try {
    const address = await lookup(lat, lng);
    if (address) { cache.set(key, address); if (cache.size > 800) cache.delete(cache.keys().next().value); }
    return { address };
  } catch (err) {
    if (!process.env.AI_QUIET) console.warn('[geo] sin dirección:', err.message);
    return { address: '' };   // el usuario puede escribirla a mano
  }
}, { auth: true, limit: [40, 60_000, 'geo'] });
