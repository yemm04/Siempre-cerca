/**
 * map.js - Componente de mapa interactivo con Leaflet y OpenStreetMap
 * Centrado en Lima y restringido a Perú. Incluye: tu ubicación, pines por tipo/urgencia, agrupación de pines
 * cercanos, círculo de alcance y mapa de calor de zonas probables.
 */
import { kindIcon } from './kind-icons.js';
import { CONFIG } from '../config.js';
import { escapeHtml } from '../utils/format.js';

const FRESH_MS = 6 * 3600 * 1000; // una alerta de menos de 6 h se considera reciente

export function createCasePinHtml(photoUrl, { resolved = false, type = 'pet', fresh = false, demo = false, kase = null } = {}) {
  const cls = ['case-pin', resolved ? 'resolved' : '', `kind-${type === 'person' ? 'person' : 'pet'}`, fresh && !resolved ? 'fresh' : '', demo ? 'demo' : ''].filter(Boolean).join(' ');
  const inner = photoUrl
    ? `<img src="${escapeHtml(photoUrl)}" alt="" />`
    : `<b class="pin-fallback">${kindIcon(kase || { type }, 24)}</b>`;
  return `<div class="${cls}">${inner}<span></span>${demo ? '<em class="pin-demo">PRUEBA</em>' : ''}</div>`;
}

/** Inicializa un mapa Leaflet en un elemento contenedor */
export function initLeafletMap(containerId, options = {}) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  if (typeof window.L === 'undefined') {
    console.warn('Leaflet no está cargado. Se utilizará mapa esquemático de respaldo.');
    return null;
  }
  const center = options.center || [CONFIG.LIMA_CENTER.lat, CONFIG.LIMA_CENTER.lng];
  const zoom = options.zoom || CONFIG.DEFAULT_ZOOM;
  const map = window.L.map(containerId, {
    center, zoom, minZoom: CONFIG.MIN_ZOOM, maxZoom: CONFIG.MAX_ZOOM, maxBounds: CONFIG.PERU_BOUNDS,
    zoomControl: false, attributionControl: true,
  });
  window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  return map;
}

const pinIcon = (c) => window.L.divIcon({
  html: createCasePinHtml(c.thumb || c.photo, {
    resolved: c.status === 'resolved', type: c.type, demo: c.isDemo, kase: c,
    fresh: Date.now() - new Date(c.createdAt || c.lastSeenAt || 0).getTime() < FRESH_MS,
  }),
  className: 'custom-leaflet-pin', iconSize: [48, 48], iconAnchor: [24, 48],
});

/**
 * Pines de casos con agrupación: los pines muy juntos se funden en una burbuja con el número de casos;
 * al tocarla el mapa se acerca. Devuelve { destroy() }.
 */
export function addCasePinsToMap(map, cases, onPinClick) {
  if (!map || typeof window.L === 'undefined') return { destroy() {} };
  const L = window.L;
  const layer = L.layerGroup().addTo(map);
  const items = cases.filter((c) => c.location?.coordinates).map((c) => ({ c, lat: c.location.coordinates[1], lng: c.location.coordinates[0] }));

  const draw = () => {
    layer.clearLayers();
    const zoom = map.getZoom();
    const size = 64; // px: dos pines más cerca que esto se agrupan
    const groups = new Map();
    for (const it of items) {
      const pt = map.project([it.lat, it.lng], zoom);
      const key = zoom >= 17 ? it.c._id : `${Math.floor(pt.x / size)}:${Math.floor(pt.y / size)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    for (const g of groups.values()) {
      if (g.length === 1) {
        const { c, lat, lng } = g[0];
        const m = L.marker([lat, lng], { icon: pinIcon(c) }).addTo(layer);
        if (typeof onPinClick === 'function') m.on('click', () => onPinClick(c));
      } else {
        const lat = g.reduce((a, x) => a + x.lat, 0) / g.length, lng = g.reduce((a, x) => a + x.lng, 0) / g.length;
        const m = L.marker([lat, lng], {
          icon: L.divIcon({ html: `<div class="pin-cluster"><b>${g.length}</b></div>`, className: 'custom-leaflet-pin', iconSize: [46, 46], iconAnchor: [23, 23] }),
        }).addTo(layer);
        m.on('click', () => map.fitBounds(L.latLngBounds(g.map((x) => [x.lat, x.lng])).pad(0.4), { maxZoom: 17 }));
      }
    }
  };
  draw();
  map.on('zoomend', draw);
  return { destroy() { map.off('zoomend', draw); layer.remove(); } };
}

/** Punto "Tú estás aquí" (azul y pulsante), como en los juegos de mapa */
export function setUserMarker(map, state, lat, lng) {
  if (!map || typeof window.L === 'undefined') return state;
  if (state?.marker) { state.marker.setLatLng([lat, lng]); return state; }
  const marker = window.L.marker([lat, lng], {
    icon: window.L.divIcon({ html: '<div class="user-dot"><i></i><b></b></div>', className: 'custom-leaflet-pin', iconSize: [26, 26], iconAnchor: [13, 13] }),
    interactive: false, zIndexOffset: 1000,
  }).addTo(map);
  return { marker };
}

// Degradado del calor: amarillo (poco probable) → naranja → rojo intenso (muy probable)
const heatColor = (s) => (s > 0.8 ? '#b91c1c' : s > 0.62 ? '#ef4444' : s > 0.45 ? '#f97316' : s > 0.28 ? '#fbbf24' : '#fde68a');
const metersBetween = (a, b) => {
  const R = 6371000, r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/**
 * Dibuja el plan de búsqueda: círculo del radio probable, mapa de calor por celdas y,
 * si se pide, los 4 cuadrantes (A1, A2, B1, B2) con el tuyo resaltado. Devuelve { destroy() }.
 */
export function drawSearchPlan(map, plan, { quadrants = false, myZone = null, volunteers = [] } = {}) {
  if (!map || typeof window.L === 'undefined' || !plan || plan.closed) return { destroy() {} };
  const L = window.L;
  const g = L.layerGroup().addTo(map);
  for (const c of plan.cells || []) {
    L.rectangle(c.bounds, { stroke: false, fillColor: heatColor(c.score), fillOpacity: 0.14 + c.score * 0.42, interactive: false }).addTo(g);
  }
  const center = [plan.center.lat, plan.center.lng];
  L.circle(center, { radius: plan.radiusKm * 1000, color: '#c8553d', weight: 2, dashArray: '6 6', fillOpacity: 0.03, interactive: false }).addTo(g);
  if (plan.center.source === 'sighting') {
    L.circleMarker([plan.origin.lat, plan.origin.lng], { radius: 5, color: '#fff', weight: 2, fillColor: '#6b7280', fillOpacity: 1, interactive: false }).addTo(g);
  }
  // Punto de partida con un pulso suave: es la referencia de todo el mapa
  L.marker(center, { icon: L.divIcon({ html: '<div class="origin-pulse"><i></i><b></b></div>', className: 'origin-marker', iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(g);

  // Los 3 puntos más probables, numerados: 1 = mira aquí primero
  const topCells = (plan.cells || []).filter((c) => c.top).sort((a, b) => b.score - a.score).slice(0, 3);
  topCells.forEach((c, i) => {
    const lat = (c.bounds[0][0] + c.bounds[1][0]) / 2, lng = (c.bounds[0][1] + c.bounds[1][1]) / 2;
    const m = Math.round(metersBetween([plan.center.lat, plan.center.lng], [lat, lng]) / 10) * 10;
    const where = m < 50 ? 'justo en el punto de partida' : m >= 1000 ? `a ${(m / 1000).toFixed(1)} km del punto de partida` : `a ${m} m del punto de partida`;
    L.marker([lat, lng], {
      icon: L.divIcon({ html: `<div class="rank-pin rank-${i + 1}">${i + 1}</div>`, className: 'rank-marker', iconSize: [0, 0] }),
      keyboard: false, zIndexOffset: 800,
    }).bindPopup(`<b>Punto ${i + 1}${i === 0 ? ' · mira aquí primero' : ''}</b><br>${where}`).addTo(g);
  });
  if (quadrants) {
    const dLat = plan.radiusKm / 111.32, dLng = plan.radiusKm / (111.32 * Math.cos((center[0] * Math.PI) / 180));
    const box = { A1: [[center[0], center[1] - dLng], [center[0] + dLat, center[1]]], A2: [[center[0], center[1]], [center[0] + dLat, center[1] + dLng]],
      B1: [[center[0] - dLat, center[1] - dLng], [center[0], center[1]]], B2: [[center[0] - dLat, center[1]], [center[0], center[1] + dLng]] };
    for (const z of plan.zones) {
      const mine = z.zone === myZone;
      const done = Boolean(z.inspected);
      // Zona revisada: se pinta de verde para que todos vean qué ya está cubierto
      L.rectangle(box[z.zone], {
        color: done ? '#2D6A4F' : mine ? '#2D6A4F' : '#6b7280', weight: mine ? 3 : done ? 2 : 1, dashArray: mine || done ? null : '2 6',
        fill: done, fillColor: '#2D6A4F', fillOpacity: 0.16,
      }).bindTooltip(`${z.zone}${z.suggested ? ' ★' : ''}${done ? ' ✓ revisada' : ''}`, { permanent: true, direction: 'center', className: 'zone-label' + (done ? ' done' : '') }).addTo(g);

      // Voluntarios de esta zona: avatares con sus iniciales (sin ubicación personal, solo la zona asignada)
      const vs = volunteers.filter((v) => v.zone === z.zone);
      if (vs.length) {
        const b = box[z.zone];
        const cLat = (b[0][0] + b[1][0]) / 2 + (b[1][0] - b[0][0]) * 0.22, cLng = (b[0][1] + b[1][1]) / 2;
        const shown = vs.slice(0, 3), extra = vs.length - shown.length;
        const html = `<div class="vol-stack">${shown.map((v) => `<span class="vol-chip ${v.color || 'sage'}${v.inspected ? ' ok' : ''}">${v.initials}${v.inspected ? '<b>✓</b>' : ''}</span>`).join('')}${extra > 0 ? `<span class="vol-chip more">+${extra}</span>` : ''}</div>`;
        L.marker([cLat, cLng], { icon: L.divIcon({ html, className: 'vol-marker', iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(g);
      }
    }
  }
  return { destroy() { g.remove(); }, bounds: L.circle(center, { radius: plan.radiusKm * 1000 }).getBounds() };
}

/** Inicializa un selector de ubicación interactivo para la creación de alertas */
export function initLocationPickerMap(containerId, initialCoords, onChange) {
  const map = initLeafletMap(containerId, { center: [initialCoords.lat, initialCoords.lng], zoom: 15 });
  if (!map) return null;
  map.on('move', () => {
    const center = map.getCenter();
    if (typeof onChange === 'function') onChange({ lat: center.lat, lng: center.lng });
  });
  return map;
}
