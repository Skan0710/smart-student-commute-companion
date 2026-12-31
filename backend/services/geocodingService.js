const axios = require('axios');
const { geocodingRepository } = require('../repositories');
const { db } = require('../db/database');
const { splitPin, inRegion, REGION } = require('../utils/pinnedPlace');
const { haversineDistance } = require('./routingService');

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

// Words that add nothing to a known area's name ("andheri station", "vile parle west")
const AREA_FILLER = new Set(['station', 'stn', 'railway', 'metro', 'terminus', 'east', 'west', 'e', 'w', 'mumbai', 'navi', 'thane', 'maharashtra', 'india']);
const CAMPUS_FILLER = new Set(['college', 'of', 'engineering', 'institute', 'campus', 'the']);
const NAME_FILLER = new Set(['chs', 'chsl', 'c', 'h', 's', 'society', 'co', 'op', 'coop', 'cooperative', 'housing', 'hsg', 'ltd', 'apartment', 'apartments', 'apt', 'building', 'bldg', 'near', 'the']);

/** The known names found in the words, longest first, and the words left over. */
function withoutKnownNames(words) {
  let rest = ` ${words} `;
  const found = [];
  const names = Object.keys(MUMBAI_KNOWN_LOCATIONS).map(clean).sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (name && rest.includes(` ${name} `)) {
      found.push(name);
      rest = rest.replace(` ${name} `, ' ');
    }
  }
  return { found, rest: rest.trim().split(' ').filter(Boolean) };
}

/**
 * The known place a trip end means, only when the text says nothing else:
 * "Sai Darshan CHS, Andheri East" is not plain Andheri East.
 */
function exactKnownPlace(query) {
  const point = knownPlace(query);
  if (!point) return null;
  const words = clean(query);
  const joined = words.replace(/ /g, '');
  if (Object.keys(MUMBAI_KNOWN_LOCATIONS).some((key) => clean(key).replace(/ /g, '') === joined)) return point;
  const campus = CAMPUS_NAMES.has(point.display_name);
  const extra = withoutKnownNames(words).rest.filter((w) => !AREA_FILLER.has(w) && !(campus && CAMPUS_FILLER.has(w)));
  return extra.length ? null : point;
}

/** The known neighbourhood closest to a point, and how far it is in km. */
function nearestKnownArea(lat, lon) {
  let best = null;
  for (const place of PLACES) {
    if (place.campus) continue;
    const km = haversineDistance(lat, lon, place.lat, place.lon);
    if (!best || km < best.km) best = { name: place.name.replace(/, (Navi )?Mumbai$/, ''), km };
  }
  return best;
}

/**
 * Whether a map result is what was asked for. Free map search often answers a
 * society's name with a shop or clinic that only shares the area in it, so the
 * result may not be named anything the student did not type, must carry the
 * words that identify the place, and must lie near an area the student named.
 */
function isSamePlace(query, candidate) {
  const words = clean(query).split(' ').filter(Boolean);
  const { found } = withoutKnownNames(words.join(' '));
  const areaWords = new Set(found.flatMap((name) => name.split(' ')));
  const identifying = words.filter((w) => !NAME_FILLER.has(w) && !AREA_FILLER.has(w) && !areaWords.has(w));
  const core = identifying.length ? identifying : words.filter((w) => !NAME_FILLER.has(w));
  const name = clean(candidate.name).split(' ').filter((w) => w && !NAME_FILLER.has(w) && !AREA_FILLER.has(w));
  const everything = new Set(clean(`${candidate.name} ${candidate.address || ''}`).split(' '));
  if (!core.length || !name.every((w) => words.includes(w)) || !core.every((w) => everything.has(w))) return false;
  const area = identifying.length && found[0] ? MUMBAI_KNOWN_LOCATIONS[Object.keys(MUMBAI_KNOWN_LOCATIONS).find((k) => clean(k) === found[0])] : null;
  return !area || haversineDistance(area.lat, area.lon, candidate.lat, candidate.lon) <= 5;
}

const USER_AGENT = { 'User-Agent': 'SmartStudentCommute/1.0 (contact@smartstudentcommute.local)' };

/** Type-ahead results from Photon, which allows searching as you type (Nominatim does not). */
async function photonSearch(query) {
  const response = await axios.get('https://photon.komoot.io/api/', {
    params: { q: query, limit: 8, bbox: `${REGION.west},${REGION.south},${REGION.east},${REGION.north}` },
    headers: USER_AGENT,
    timeout: 4000
  });
  return (response.data?.features || []).flatMap(({ properties: p, geometry }) => {
    const [lon, lat] = geometry?.coordinates || [];
    const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ');
    if (!name || !inRegion(lat, lon)) return [];
    // Municipal ward codes ("K/E Ward") mean nothing to a student
    const address = [p.street, p.locality, p.district, p.city].filter((part) => part && !/\bward\b/i.test(part)).join(', ');
    return [{ name, address, lat, lon }];
  });
}

async function nominatimSearch(query) {
  const response = await axios.get('https://nominatim.openstreetmap.org/search', {
    params: {
      q: query,
      countrycodes: 'in',
      format: 'json',
      limit: 5,
      viewbox: `${REGION.west},${REGION.north},${REGION.east},${REGION.south}`,
      bounded: 1
    },
    headers: USER_AGENT,
    timeout: 4000
  });
  return (response.data || []).map((item) => ({
    name: item.name || String(item.display_name).split(',')[0],
    address: item.display_name,
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon)
  }));
}

const suggestionCache = new Map();

/**
 * Places the student can choose from while typing. Nothing is chosen for them,
 * so results need not match as strictly as a typed name does.
 */
async function searchPlaces(query) {
  const words = clean(String(query || ''));
  if (words.length < 3) return [];
  if (suggestionCache.has(words)) return suggestionCache.get(words);

  const known = PLACES.filter((p) => [p.name, ...p.aliases].some((alias) => ` ${clean(alias)}`.includes(` ${words}`)))
    .slice(0, 3)
    .map((p) => ({ label: p.name, detail: p.campus ? 'College' : 'Area', lat: p.lat, lon: p.lon }));

  let web = [];
  let searched = true;
  try {
    web = (await photonSearch(query)).map(({ name, address, lat, lon }) => {
      const area = nearestKnownArea(lat, lon);
      const near = area && area.km <= 3 && !clean(name).includes(clean(area.name)) ? area.name : '';
      return { label: near ? `${name}, ${near}` : name, detail: address || (area ? `Near ${area.name}` : ''), lat, lon };
    });
  } catch (err) {
    searched = false;
    console.warn(`Place search failed: ${err.message}`);
  }

  const seen = new Set();
  const results = [...known, ...web]
    .filter((place) => {
      const key = clean(place.label);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, 7);
  if (searched) {
    if (suggestionCache.size >= 500) suggestionCache.delete(suggestionCache.keys().next().value);
    suggestionCache.set(words, results);
  }
  return results;
}

/** A readable name for a spot clicked on the map. The spot itself is never moved. */
async function describeSpot(lat, lon) {
  const area = nearestKnownArea(lat, lon);
  try {
    const { data } = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { lat, lon, format: 'jsonv2', zoom: 18, addressdetails: 1 },
      headers: USER_AGENT,
      timeout: 4000
    });
    const a = data?.address || {};
    const name = data?.name || a.residential || a.building || a.road;
    const locality = [a.neighbourhood, a.suburb].find((part) => part && !/\bward\b/i.test(part)) || area?.name;
    if (name) return [name, name === locality ? '' : locality].filter(Boolean).join(', ').slice(0, 70);
  } catch (err) {
    console.warn(`Reverse geocoding failed: ${err.message}`);
  }
  return area ? `Pinned spot near ${area.name}` : 'Pinned spot';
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
 * Geocodes a trip end to { lat, lon, display_name }
 * 1. A spot the student pinned or chose, used exactly
 * 2. A known area or college, when the text names nothing else
 * 3. The real Mumbai GTFS stops database (7,500+ stops)
 * 4. SQLite cache, then OpenStreetMap, accepting only a result that is that place
 */
async function geocodeArea(query) {
  if (!query || typeof query !== 'string') {
    throw new Error('Valid query string is required for geocoding');
  }

  const pinned = splitPin(query);
  if (pinned.lat !== undefined) return { lat: pinned.lat, lon: pinned.lon, display_name: pinned.label };

  const normalized = pinned.label.toLowerCase();

  const known = exactKnownPlace(normalized);
  if (known) return known;

  try {
    const stop = namedStop(normalized);
    if (stop) return stop;
  } catch (dbErr) {
    // Non-fatal, proceed to cache / web fallback
  }

  try {
    const cached = geocodingRepository.findByQuery(normalized);
    // Entries saved before matching was strict may point somewhere else
    if (cached && isSamePlace(normalized, { name: String(cached.display_name).split(',')[0], address: cached.display_name, lat: cached.lat, lon: cached.lon })) {
      return { lat: cached.lat, lon: cached.lon, display_name: cached.display_name };
    }
  } catch (err) {
    console.error('Geocoding cache read error:', err.message);
  }

  for (const search of [nominatimSearch, photonSearch]) {
    try {
      const match = (await search(normalized)).find((candidate) => isSamePlace(normalized, candidate));
      if (!match) continue;
      const result = { lat: match.lat, lon: match.lon, display_name: match.address || match.name };
      try {
        geocodingRepository.upsert({ query: normalized, ...result, created_at: Date.now() });
      } catch (cacheErr) {
        console.error('Failed to save to geocoding cache:', cacheErr.message);
      }
      return result;
    } catch (apiErr) {
      console.warn(`Place lookup failed for "${query}": ${apiErr.message}`);
    }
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
  exactKnownPlace,
  isSamePlace,
  searchPlaces,
  describeSpot,
  mentionsCampus,
  MUMBAI_KNOWN_LOCATIONS
};
