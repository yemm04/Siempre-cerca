/**
 * geo.js - Utilidades geográficas y cálculo de distancias
 * Fórmula de Haversine y geolocalización con el centro de Lima como respaldo.
 */
import { CONFIG } from '../config.js';

/**
 * Calcula la distancia en kilómetros entre dos puntos (lat/lng) con la fórmula de Haversine
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radio de la Tierra en km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Obtiene la ubicación del usuario mediante la API de Geolocalización del navegador.
 * Si el usuario deniega el permiso o falla, devuelve las coordenadas de Miraflores, Lima.
 */
export async function getCurrentUserPosition() {
  if (!navigator.geolocation) {
    return { ...CONFIG.LIMA_CENTER, isDefault: true };
  }

  const intentar = (opts) => new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, isDefault: false }),
      (err) => resolve({ error: err && err.code }),
      opts
    );
  });
  // 1) precisión alta (GPS, celular); 2) si falla por tiempo o señal, ubicación aproximada (PC por wifi/IP)
  let r = await intentar({ timeout: 6000, enableHighAccuracy: true, maximumAge: 60000 });
  if (r.error === 1) return { ...CONFIG.LIMA_CENTER, isDefault: true }; // permiso denegado: no insistir
  if (r.error) r = await intentar({ timeout: 15000, enableHighAccuracy: false, maximumAge: 300000 });
  return r.error ? { ...CONFIG.LIMA_CENTER, isDefault: true } : r;
}
