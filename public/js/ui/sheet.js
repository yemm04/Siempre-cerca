/**
 * sheet.js - Hoja inferior arrastrable (solo celular, ≤767px), como Uber o Google Maps.
 * Solo la barrita superior se arrastra: el contenido hace scroll normal y no se pelea con el mapa.
 * Tres alturas: asomada, media y completa. Un toque en la barrita alterna entre media y completa.
 * La altura se guarda en la variable CSS --sheet-h del contenedor `screen`.
 *
 * @param {HTMLElement} screen   elemento donde se define --sheet-h
 * @param {HTMLElement} handle   barrita (debe aceptar eventos de puntero)
 * @param {() => number} avail   alto disponible para la hoja (entre el encabezado y las barras inferiores)
 */
export function setupSheet(screen, handle, avail, { ratios = [0.2, 0.5, 0.88], start = 1 } = {}) {
  if (!screen || !handle) return null;
  const mobile = () => window.matchMedia('(max-width: 767px)').matches;
  const snaps = () => { const a = Math.max(300, avail()); return ratios.map((r) => Math.round(a * r)); };
  const cur = () => parseFloat(getComputedStyle(screen).getPropertyValue('--sheet-h')) || snaps()[idx];
  let idx = start;
  const apply = (h, animate = true) => { screen.style.setProperty('--sheet-h', `${h}px`); screen.classList.toggle('sheet-drag', !animate); };
  const go = (i) => { idx = Math.max(0, Math.min(2, i)); apply(snaps()[idx]); };
  if (mobile()) go(1);
  const onResize = () => { if (!document.body.contains(handle)) { window.removeEventListener('resize', onResize); return; } if (mobile()) go(idx); };
  window.addEventListener('resize', onResize);

  let y0 = 0, h0 = 0, moved = false, drag = false;
  handle.style.touchAction = 'none';
  handle.addEventListener('pointerdown', (e) => {
    if (!mobile()) return;
    drag = true; moved = false; y0 = e.clientY; h0 = cur();
    handle.setPointerCapture?.(e.pointerId);
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = y0 - e.clientY; if (Math.abs(dy) > 4) moved = true;
    const sn = snaps(); apply(Math.max(sn[0], Math.min(sn[2], h0 + dy)), false);
  });
  const end = () => {
    if (!drag) return; drag = false;
    if (!moved) { go(idx === start ? 2 : start); return; }
    const c = cur(), sn = snaps(); let best = 0;
    sn.forEach((v, i) => { if (Math.abs(v - c) < Math.abs(sn[best] - c)) best = i; });
    go(best);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  // Ajusta la altura al contenido (sin pasar de la altura completa ni bajar de la media)
  const fit = (px) => { if (!mobile()) return; const sn = snaps(); const h = Math.max(sn[1], Math.min(sn[2], px)); idx = h >= sn[2] ? 2 : 1; apply(h); };
  return { go, fit, current: () => idx };
}
