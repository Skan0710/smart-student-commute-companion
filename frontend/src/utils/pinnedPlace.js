/*
 * A trip end picked on the map or from the search list is written as
 * "Sai Darshan CHS [19.22912,72.85670]", so the exact spot travels with the name.
 * Mirrors backend/utils/pinnedPlace.js.
 */
const PIN = /\s*\[\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*\]$/;
const MAX_LABEL = 70;

export const inRegion = (lat, lon) => lat >= 18.8 && lat <= 19.5 && lon >= 72.7 && lon <= 73.25;

export function splitPin(value) {
  const text = String(value || '');
  const match = text.match(PIN);
  if (!match) return { label: text };
  return { label: text.slice(0, match.index), lat: Number(match[1]), lon: Number(match[2]) };
}

/** The part of a trip end the student should see. */
export const placeLabel = (value) => splitPin(value).label;

export const withPin = (label, lat, lon) =>
  `${String(label).replace(/[[\]]/g, '').slice(0, MAX_LABEL).trim() || 'Pinned spot'} [${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}]`;
