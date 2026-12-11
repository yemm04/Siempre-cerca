/**
 * kind-icons.js - Íconos según quién desapareció: perro, gato, hombre o mujer.
 * Se usan en los pines del mapa, las tarjetas y cuando una alerta no tiene foto.
 * "subtype" lo elige el usuario al crear la alerta (dog | cat | other | male | female);
 * en alertas antiguas sin ese dato se deduce del texto (mascotas) o se muestra una persona neutra.
 */
const CUT = 'var(--icon-cut, rgba(0,0,0,.45))';

const SVG = {
  // Perro: contorno (orejas caídas, hocico y nariz) basado en el ícono "dog" de Lucide (licencia ISC)
  dog: `<path d="M11.25 16.25h1.5L12 17z"/><path d="M16 14v.5"/><path d="M4.42 11.247A13.152 13.152 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.702 11.702 0 0 0-.493-3.309"/><path d="M8 14v.5"/><path d="M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.497 7.497 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5"/>`,
  cat: `<path d="M5 4.2 9.3 8h5.4L19 4.2c1 2.1 1.3 4.6.7 6.7.5.9.7 1.9.7 3 0 3.7-3.6 6.2-8.4 6.2s-8.4-2.5-8.4-6.2c0-1.1.2-2.1.7-3C3.7 8.8 4 6.3 5 4.2z"/>
    <ellipse cx="9" cy="12.6" rx=".95" ry="1.3" fill="${CUT}"/><ellipse cx="15" cy="12.6" rx=".95" ry="1.3" fill="${CUT}"/>
    <path d="m12 15.1-1.2 1.4h2.4z" fill="${CUT}"/>
    <path d="M2.8 15.2 7 14.8M2.9 17.6l4.1-1.1M21.2 15.2 17 14.8M21.1 17.6l-4.1-1.1" stroke="${CUT}" stroke-width=".8" stroke-linecap="round" fill="none"/>`,
  pet: `<ellipse cx="7" cy="9.5" rx="2" ry="2.6"/><ellipse cx="17" cy="9.5" rx="2" ry="2.6"/><ellipse cx="10.2" cy="5.8" rx="1.9" ry="2.5"/><ellipse cx="13.8" cy="5.8" rx="1.9" ry="2.5"/>
    <path d="M12 11.2c-3.1 0-5.5 2.8-5.5 5.2 0 1.9 1.5 2.8 3.1 2.8 1.1 0 1.7-.5 2.4-.5s1.3.5 2.4.5c1.6 0 3.1-.9 3.1-2.8 0-2.4-2.4-5.2-5.5-5.2z"/>`,
  male: `<circle cx="12" cy="4.6" r="2.7"/><rect x="7.6" y="8.4" width="8.8" height="7" rx="2.4"/>
    <rect x="8.4" y="13.6" width="3.2" height="7.8" rx="1.5"/><rect x="12.4" y="13.6" width="3.2" height="7.8" rx="1.5"/>`,
  female: `<circle cx="12" cy="4.6" r="2.7"/>
    <path d="M12 8.2c1.7 0 3.100.9 3.700 2.400L18.400 18H5.600l2.700-7.400C8.900 9.100 10.300 8.200 12 8.200z"/>
    <rect x="9" y="16.600" width="2.200" height="4.800" rx="1.100"/><rect x="12.800" y="16.600" width="2.200" height="4.800" rx="1.100"/>`,
  person: `<circle cx="12" cy="7.6" r="3.5"/><path d="M5 20.5c0-4.2 3-6.8 7-6.8s7 2.6 7 6.8z"/>`,
};

const CAT_RE = /\b(gat[oa]s?|minino|felin[oa])\b/i;

/** 'dog' | 'cat' | 'pet' | 'male' | 'female' | 'person' */
export function caseKind(c = {}) {
  if (c.type === 'person') return c.subtype === 'male' || c.subtype === 'female' ? c.subtype : 'person';
  if (c.subtype === 'dog' || c.subtype === 'cat') return c.subtype;
  if (c.subtype === 'other') return 'pet';
  return CAT_RE.test(`${c.breedOrAge || ''} ${c.description || ''}`) ? 'cat' : 'dog';
}

export const kindName = (c) => ({ dog: 'Perro', cat: 'Gato', pet: 'Mascota', male: 'Hombre', female: 'Mujer', person: 'Persona' }[caseKind(c)]);

export function kindIcon(c, size = 24) {
  const k = caseKind(c);
  const paint = k === 'dog' ? 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor"';
  return `<svg class="kind-icon kind-${k}" viewBox="0 0 24 24" width="${size}" height="${size}" ${paint} aria-hidden="true">${SVG[k]}</svg>`;
}
