/**
 * volunteers.js - Equipo de búsqueda de un caso
 * Mapa con 4 cuadrantes alrededor del último lugar visto; el voluntario elige su zona y la marca como revisada.
 */
import { kindIcon, caseKind } from '../ui/kind-icons.js';
import { renderIcon } from '../ui/icons.js';
import { renderNav, mountNavEvents } from '../ui/nav.js';
import { searchesService } from '../services/searches.js';
import { casesService } from '../services/cases.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml } from '../utils/format.js';
import { setupSheet } from '../ui/sheet.js';
import { initLeafletMap, drawSearchPlan, setUserMarker } from '../ui/map.js';
import { appState } from '../state.js';

export function render() {
  return `<div class="screen volunteers-screen" id="volunteers-root"><p class="sub-intro empty" style="padding:40px">Cargando…</p></div>`;
}

// Cuadrantes respecto al punto de partida: A = norte, B = sur · 1 = oeste, 2 = este
const ZONE_NAMES = ['A1', 'A2', 'B1', 'B2'];

const sig = (vs, pl) => JSON.stringify([vs.map((v) => [v.zone, v.inspected]), (pl?.zones || []).map((z) => [z.zone, z.inspected])]);

export function mount(root, params) {
  let lastSig = null;
  const container = root.querySelector('#volunteers-root');
  const caseId = params?.id;

  const loadData = async () => {
    try {
      const caseItem = await casesService.get(caseId);
      if (!caseItem) { container.innerHTML = '<p class="sub-intro empty" style="padding:40px">Alerta no encontrada.</p>'; return; }
      const [volunteerList, myParts, plan] = await Promise.all([
        searchesService.volunteers(caseId), searchesService.myParticipations(), casesService.plan(caseId).catch(() => null)]);
      lastSig = sig(volunteerList, plan);
      const mine = myParts.find((p) => p.caseId === caseId);
      const myZone = mine?.zone || null;
      const inspected = Boolean(mine?.inspected);
      const open = caseItem.status === 'active';
      const doneZones = (plan?.zones || []).filter((z) => z.inspected).length;
      const [lng, lat] = caseItem.location.coordinates;

      container.innerHTML = `
        <header class="simple-header">
          <button type="button" class="back" id="btn-back">${renderIcon('arrow')} Volver</button>
          <span>Equipo de búsqueda</span>
          <span class="header-spacer"></span>
        </header>

        <div class="volunteer-mapbox">
          <div class="volunteer-map" id="volunteer-map"></div>
          ${open ? `<button type="button" class="map-fab" id="btn-saw-fab">${renderIcon('eye')}<span>Lo vi</span></button>` : ''}
        </div>

        <section class="volunteer-panel" id="volunteer-panel">
          <button type="button" class="sheet-handle" id="sheet-handle" aria-label="Subir o bajar el panel"><i></i></button>
          <div class="team-card">
            <div class="team-head">
              <span class="team-photo kind-${caseKind(caseItem)}">${(caseItem.thumb || caseItem.photo) ? `<img src="${escapeHtml(caseItem.thumb || caseItem.photo)}" alt="${escapeHtml(caseItem.name)}" />` : kindIcon(caseItem, 34)}</span>
              <div class="team-title">
                <p class="eyebrow">Estás buscando a</p>
                <h2>${escapeHtml(caseItem.name)}</h2>
                <small>${escapeHtml(caseItem.lastSeenText || 'Lima')}</small>
              </div>
              ${open ? '<span class="live"><i></i> EN VIVO</span>' : ''}
            </div>

            ${open ? `
            <div class="team-progress" role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${doneZones}">
              <div class="team-progress-top"><b>${doneZones} de 4 zonas revisadas</b><span>${volunteerList.length} ${volunteerList.length === 1 ? 'voluntario' : 'voluntarios'}</span></div>
              <div class="team-bar"><i style="width:${(doneZones / 4) * 100}%"></i></div>
            </div>
            <div class="assignment">
              <div class="icon-box green">${renderIcon('location')}</div>
              <div>
                <small>${myZone ? 'Tu zona asignada' : 'Elige tu zona'}</small>
                <b>${myZone ? `Cuadrante ${escapeHtml(myZone)}${inspected ? ' · ✓ revisada' : ''}` : 'Toca un cuadrante abajo'}</b>
              </div>
            </div>` : '<p class="sub-intro">Esta alerta ya no está activa.</p>'}
          </div>

          ${open ? `
          ${plan && !plan.closed ? `<p class="plan-legend"><i></i><span>Radio probable: ${plan.radiusKm.toFixed(1)} km (${escapeHtml(plan.categoryLabel.toLowerCase())}). El cuadrante con ★ es el que más necesita ayuda ahora.</span></p>
          <p class="rank-legend"><span class="rank-dot r1">1</span><span class="rank-dot r2">2</span><span class="rank-dot r3">3</span><span>Puntos más probables: empieza por el <b>1</b>.</span></p>` : ''}
          <div class="zone-picker" style="display:flex;gap:8px;margin:10px 0">
            ${ZONE_NAMES.map((z) => { const info = plan?.zones?.find((x) => x.zone === z); return `<button type="button" class="button ${z === myZone ? 'primary' : 'outline'}" data-zone="${z}" style="flex:1;min-height:42px">${z}${info?.suggested ? ' ★' : ''}${info?.inspected ? ' ✓' : ''}</button>`; }).join('')}
          </div>` : ''}

          <h3>Personas buscando</h3>
          <div class="volunteer-list">
            ${volunteerList.length ? volunteerList.map((v) => `
              <div>
                <span class="vol-avatar ${escapeHtml(v.color || 'sage')}">${escapeHtml(v.initials)}</span>
                <div><b>${escapeHtml(v.name)}</b><small>${escapeHtml(v.area)}${v.inspected ? ' · ✓ revisada' : ''}</small></div>
              </div>`).join('') : '<p class="sub-intro empty">Aún nadie se unió. ¡Sé la primera persona!</p>'}
          </div>

          ${open ? `<button type="button" class="button alert big-action" id="btn-saw">${renderIcon('eye')}<span>Lo vi · registrar avistamiento</span></button>` : ''}
          ${open && myZone ? `
          <button type="button" class="button big-action ${inspected ? 'soft' : 'primary'}" id="btn-inspect-zone">
            ${renderIcon('check')}<span>${inspected ? 'Zona marcada como revisada' : 'Marcar mi zona como revisada'}</span>
          </button>` : ''}
          ${open ? `<button type="button" class="button outline big-action share-search" id="btn-share-search">${renderIcon('share')}<span>Compartir búsqueda</span></button>` : ''}
        </section>

        ${renderNav('community')}
      `;
      mountNavEvents(container);

      // Mapa: radio probable, mapa de calor, los 4 cuadrantes y tu ubicación
      try {
        const map = initLeafletMap('volunteer-map', { center: [lat, lng], zoom: 16 });
        if (map) {
          setTimeout(() => map.invalidateSize(), 150);
          const mb = container.querySelector('.volunteer-mapbox');
          if (mb && 'ResizeObserver' in window) new ResizeObserver(() => map.invalidateSize()).observe(mb);
        }
        if (map && window.L) {
          if (plan && !plan.closed) {
            const layer = drawSearchPlan(map, plan, { quadrants: true, myZone, volunteers: volunteerList });
            if (layer.bounds) map.fitBounds(layer.bounds.pad(0.1), { maxZoom: 17 });
          } else {
            window.L.circleMarker([lat, lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#C8553D', fillOpacity: 1 }).addTo(map);
          }
          const me = appState.getLocation();
          if (me && !me.isDefault) setUserMarker(map, null, me.lat, me.lng);
        }
      } catch (e) { console.warn('Mapa no disponible:', e); }

      container.querySelector('#btn-share-search')?.addEventListener('click', async () => {
        const url = `${window.location.origin}/#/caso/${caseId}`;
        const text = `Ayúdanos a buscar a ${caseItem.name}. Mira la alerta y súmate a la búsqueda:`;
        try {
          if (navigator.share) { await navigator.share({ title: `Búsqueda de ${caseItem.name}`, text, url }); return; }
          await navigator.clipboard.writeText(`${text} ${url}`);
          showToast('Enlace copiado: pégalo en WhatsApp', 'success');
        } catch (err) { if (err?.name !== 'AbortError') showToast('No se pudo compartir. Copia el enlace desde la barra de direcciones.', 'info'); }
      });

      setupSheet(container, container.querySelector('#sheet-handle'), () => window.innerHeight - 65 - 70);
      container.querySelectorAll('#btn-saw, #btn-saw-fab').forEach((b) => b.addEventListener('click', () => { window.location.hash = `#/caso/${caseId}/avistamiento`; }));
      container.querySelector('#btn-back')?.addEventListener('click', () => { window.location.hash = `#/caso/${caseId}`; });

      container.querySelectorAll('[data-zone]').forEach((btn) => btn.addEventListener('click', async () => {
        try {
          await searchesService.join(caseId, btn.dataset.zone);
          showToast(`Te uniste al cuadrante ${btn.dataset.zone}`, 'success');
          loadData();
        } catch (err) { showToast(err.message || 'No se pudo unir a la búsqueda', 'error'); }
      }));

      container.querySelector('#btn-inspect-zone')?.addEventListener('click', async () => {
        try {
          const res = await searchesService.markZoneInspected(caseId);
          showToast(res.inspected ? `¡Zona ${myZone} marcada como revisada!` : 'Zona desmarcada', 'success');
          loadData();
        } catch (err) { showToast(err.message || 'Error al actualizar la zona', 'error'); }
      });
    } catch (err) {
      container.innerHTML = `<p class="sub-intro empty" style="padding:40px">${escapeHtml(err.message)}</p>`;
    }
  };

  loadData();

  // En vivo: cada 15 s revisa si alguien se unió o marcó una zona; solo redibuja si hubo cambios
  const liveTimer = setInterval(async () => {
    if (!container.isConnected) { clearInterval(liveTimer); return; }
    try {
      const [vs, pl] = await Promise.all([searchesService.volunteers(caseId), casesService.plan(caseId).catch(() => null)]);
      if (lastSig !== null && sig(vs, pl) !== lastSig) await loadData();
    } catch { /* sin conexión: se intenta en el próximo ciclo */ }
  }, 15000);
}


