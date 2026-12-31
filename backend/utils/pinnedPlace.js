/*
 * A trip end the student picked on the map or from the search list is written as
 * "Sai Darshan CHS [19.22912,72.85670]", so the exact spot travels with the name
 * through saved commutes and every planning request.
 */
const PIN = /\s*\[\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*\]$/;
// Mumbai, Navi Mumbai and Thane, the region the planner covers
const REGION = { south: 18.8, north: 19.5, west: 72.7, east: 73.25 };

const inRegion = (lat, lon) =>
  lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;

/** @returns {{ label: string, lat?: number, lon?: number }} */
function splitPin(value) {
  const text = String(value || '').trim();
  const match = text.match(PIN);
  if (!match) return { label: text };
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  const label = text.slice(0, match.index).trim();
  return inRegion(lat, lon) ? { label: label || 'Pinned spot', lat, lon } : { label };
}

const withPin = (label, lat, lon) => `${label} [${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}]`;

module.exports = { splitPin, withPin, inRegion, REGION };
