const axios = require('axios');
const { geocodingRepository } = require('../repositories');
const { db } = require('../db/database');

// The places the planner knows by name, shared with the map so that the pin shown
// while typing is the pin the route starts from. Positions are from OpenStreetMap.
const PLACES = require('../../frontend/src/data/places.json');

const MUMBAI_KNOWN_LOCATIONS = {};
for (const place of PLACES) {
  const point = { lat: place.lat, lon: place.lon, display_name: place.name };
  for (const alias of place.aliases) MUMBAI_KNOWN_LOCATIONS[alias] = point;
}

const clean = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Names that are a college or campus, which win over a neighbourhood named beside them
const CAMPUS_NAMES = new Set(PLACES.filter((p) => p.campus).map((p) => p.name));

/**
 * A known place named by the query: exactly, or by a known name found in it as
 * whole words ("andheri east station" is Andheri East; "NMIMS Vile Parle" is
 * NMIMS; "cooper hospital" is not SPIT). A college beats a neighbourhood, and
 * otherwise the longest name wins. null if the query names none.
 */
function knownPlace(query) {
  const words = clean(String(query || ''));
  if (!words) return null;
  const joined = words.replace(/ /g, '');
  const padded = ` ${words} `;
  let best = null;
  for (const [key, point] of Object.entries(MUMBAI_KNOWN_LOCATIONS)) {
    const name = clean(key);
    if (name.replace(/ /g, '') === joined) return point;
    if (!padded.includes(` ${name} `)) continue;
    const rank = (CAMPUS_NAMES.has(point.display_name) ? 1000 : 0) + name.length;
    if (!best || rank > best.rank) best = { rank, point };
  }
  return best?.point || null;
}

/**
 * A transit stop whose name starts with the query, or merely contains it. A
 * railway or metro station wins over a bus stop: it is the landmark people mean.
 */
function namedStop(query, { anywhere = false } = {}) {
  const words = clean(query);
  if (words.length < 3) return null;
  const match = db.prepare(`
    SELECT stop_name, stop_lat, stop_lon
    FROM gtfs_stops
    WHERE stop_name LIKE ?
    ORDER BY substr(stop_id, 1, 4) = 'STN_' DESC, length(stop_name)
    LIMIT 1
  `).get(anywhere ? `%${words}%` : `${words}%`);
  if (!match?.stop_lat || !match?.stop_lon) return null;
  return { lat: match.stop_lat, lon: match.stop_lon, display_name: match.stop_name };
}

/**
 * Geocodes an area query to { lat, lon, display_name }
 * 1. Checks local Mumbai lookup
 * 2. Checks real Mumbai GTFS stops database (7,500+ stops)
 * 3. Checks SQLite cache
 * 4. Queries OpenStreetMap Nominatim within Mumbai, Navi Mumbai and Thane
 */
async function geocodeArea(query) {
  if (!query || typeof query !== 'string') {
    throw new Error('Valid query string is required for geocoding');
  }

  const normalized = query.trim().toLowerCase();

  // 1. A known place
  const known = knownPlace(normalized);
  if (known) return known;

  // 2. A transit stop of that name
  try {
    const stop = namedStop(normalized);
    if (stop) return stop;
  } catch (dbErr) {
    // Non-fatal, proceed to cache / web fallback
  }

  // 3. Check SQLite Cache
  try {
    const cached = geocodingRepository.findByQuery(normalized);
    if (cached) {
      return {
        lat: cached.lat,
        lon: cached.lon,
        display_name: cached.display_name
      };
    }
  } catch (err) {
    console.error('Geocoding cache read error:', err.message);
  }

  // 4. Query Nominatim, held to the region [72.75, 18.80, 73.25, 19.35]. Adding
  // "Mumbai" to the words would lose places that are in Navi Mumbai
  try {
    const url = 'https://nominatim.openstreetmap.org/search';
    const response = await axios.get(url, {
      params: {
        q: normalized,
        countrycodes: 'in',
        format: 'json',
        limit: 1,
        addressdetails: 1,
        viewbox: '72.75,19.35,73.25,18.80',
        bounded: 1
      },
      headers: {
        'User-Agent': 'SmartStudentCommute/1.0 (contact@smartstudentcommute.local)'
      },
      timeout: 4000
    });

    if (response.data && response.data.length > 0) {
      const item = response.data[0];
      const result = {
        lat: parseFloat(item.lat),
        lon: parseFloat(item.lon),
        display_name: item.display_name
      };

      // Save to SQLite Cache
      try {
        geocodingRepository.upsert({
          query: normalized,
          lat: result.lat,
          lon: result.lon,
          display_name: result.display_name,
          created_at: Date.now()
        });
      } catch (cacheErr) {
        console.error('Failed to save to geocoding cache:', cacheErr.message);
      }

      return result;
    }
  } catch (apiErr) {
    console.warn(`Nominatim geocoding failed for "${query}": ${apiErr.message}. Using Mumbai center fallback.`);
  }

  // Last, a stop with the query somewhere in its name ("Lal Baug" in "Nr. Lal Baug Market")
  try {
    const stop = namedStop(normalized, { anywhere: true });
    if (stop) return stop;
  } catch (dbErr) {
    // Non-fatal
  }

  // Not found. Central Mumbai, flagged so that no route is planned from a guess
  return {
    lat: 19.0760,
    lon: 72.8777,
    display_name: `${query} (Estimated Mumbai Area)`,
    estimated: true
  };
}

/** Whether text names a campus by any of its names ("DJSCE" is D.J. Sanghvi College). */
function mentionsCampus(text, college) {
  const point = knownPlace(college);
  const aliases = point && CAMPUS_NAMES.has(point.display_name)
    ? PLACES.filter((place) => place.name === point.display_name).flatMap((place) => place.aliases)
    : [];
  const padded = ` ${clean(String(text || ''))} `;
  return [college, ...aliases].some((name) => clean(String(name || '')) && padded.includes(` ${clean(String(name))} `));
}

module.exports = {
  geocodeArea,
  knownPlace,
  mentionsCampus,
  MUMBAI_KNOWN_LOCATIONS
};
