const axios = require('axios');

/**
 * Calculates straight line distance in km between two GPS points (Haversine formula)
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of the Earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Generates intermediate coordinates between start and end for smooth fallback geometry
 */
function generateFallbackGeometry(lat1, lon1, lat2, lon2, steps = 10) {
  const coordinates = [];
  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    const lat = lat1 + (lat2 - lat1) * ratio;
    const lon = lon1 + (lon2 - lon1) * ratio;
    // coordinates in GeoJSON format are [longitude, latitude]
    coordinates.push([lon, lat]);
  }
  return {
    type: 'LineString',
    coordinates
  };
}

// In-memory cache for OSRM route geometries to eliminate redundant API calls and prevent rate limiting
const routeGeometryCache = new Map();
const ROUTE_CACHE_MAX = 500;

function getCacheKey(mode, coordsStr) {
  return `${mode}:${coordsStr}`;
}

function setCache(key, data) {
  if (routeGeometryCache.size >= ROUTE_CACHE_MAX) {
    const firstKey = routeGeometryCache.keys().next().value;
    routeGeometryCache.delete(firstKey);
  }
  routeGeometryCache.set(key, { data, timestamp: Date.now() });
}

function getCache(key) {
  const cached = routeGeometryCache.get(key);
  if (!cached) return null;
  // Valid for 2 hours; streets and footpaths change rarely, so those keep for a day
  const hours = key.startsWith('walking:') ? 24 : 2;
  if (Date.now() - cached.timestamp > hours * 60 * 60 * 1000) {
    routeGeometryCache.delete(key);
    return null;
  }
  return cached.data;
}

const DRIVING_URL = 'https://router.project-osrm.org/route/v1/driving';
// The OSRM demo server above ignores its walking profile and returns car routes,
// so footpaths come from FOSSGIS, which asks for at most one request a second.
const FOOT_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const ROUTING_HEADERS = { 'User-Agent': 'SmartStudentCommute/1.0 (contact@smartstudentcommute.local)' };
const FOOT_SPACING_MS = 1100;
const FOOT_MAX_WAIT_MS = 8000;

let nextFootSlot = 0;

/** Resolves when this request may be sent, or false if the queue is too long. */
function waitForFootSlot() {
  const now = Date.now();
  const at = Math.max(now, nextFootSlot);
  if (at - now > FOOT_MAX_WAIT_MS) return Promise.resolve(false);
  nextFootSlot = at + FOOT_SPACING_MS;
  return new Promise((resolve) => setTimeout(() => resolve(true), at - now));
}

// Requests already on their way, so routes that share a leg share one call
const inFlight = new Map();

/**
 * Fetches routing geometry and estimated travel duration using OSRM.
 * mode: 'driving' or 'walking'
 */
function getOsrmRoute(origin, destination, mode = 'driving') {
  const key = `${mode}:${origin.lon},${origin.lat};${destination.lon},${destination.lat}`;
  if (!inFlight.has(key)) {
    inFlight.set(key, requestOsrmRoute(origin, destination, mode).finally(() => inFlight.delete(key)));
  }
  return inFlight.get(key);
}

async function requestOsrmRoute(origin, destination, mode) {
  const profile = mode === 'walking' ? 'walking' : 'driving';
  const coordsKey = `${origin.lon.toFixed(5)},${origin.lat.toFixed(5)};${destination.lon.toFixed(5)},${destination.lat.toFixed(5)}`;
  const cacheKey = getCacheKey(profile, coordsKey);

  const cached = getCache(cacheKey);
  if (cached) {
    return cached;
  }

  const base = profile === 'walking' ? FOOT_URL : DRIVING_URL;
  const url = `${base}/${coordsKey}?overview=full&geometries=geojson&steps=false`;

  try {
    if (profile === 'walking' && !(await waitForFootSlot())) {
      throw new Error('footpath queue is busy');
    }
    const response = await axios.get(url, { timeout: 4500, headers: ROUTING_HEADERS });
    if (response.data && response.data.routes && response.data.routes.length > 0) {
      const route = response.data.routes[0];
      const distanceKm = +(route.distance / 1000).toFixed(2);
      // In Mumbai, driving speed during peak hours is slower (~22 km/h city average)
      let durationMinutes = Math.round(route.duration / 60);
      if (mode === 'driving') {
        durationMinutes = Math.max(10, Math.round(distanceKm * 2.8 + 8));
      } else {
        durationMinutes = Math.max(3, Math.round(distanceKm * 13.3));
      }

      const result = {
        success: true,
        source: 'OSRM Real Road Network API',
        distanceKm,
        durationMinutes,
        geometry: route.geometry,
        legs: route.legs
      };

      setCache(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn(`OSRM ${mode} route calculation failed: ${err.message}. Using fallback geometry.`);
  }

  // Fallback calculation using Haversine
  const distanceKm = +(haversineDistance(origin.lat, origin.lon, destination.lat, destination.lon) * 1.3).toFixed(2);
  let durationMinutes = 0;
  if (mode === 'walking') {
    durationMinutes = Math.max(5, Math.round(distanceKm * 13.5));
  } else {
    durationMinutes = Math.max(12, Math.round(distanceKm * 2.9 + 10));
  }

  return {
    success: false,
    source: 'Estimated Route (Haversine Grid)',
    distanceKm,
    durationMinutes,
    geometry: generateFallbackGeometry(origin.lat, origin.lon, destination.lat, destination.lon),
    legs: []
  };
}

/**
 * The road path through a list of points, with the driven length of each hop.
 * @param {Array<{lat:number, lon:number}>} points
 * @returns {Promise<{coordinates: Array, km: number, hopKm: number[]} | null>}
 */
async function getRoadPath(points) {
  if (!points || points.length < 2) return null;
  const coordsStr = points.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const cacheKey = getCacheKey('road-path', coordsStr);
  const cached = getCache(cacheKey);
  if (cached) return cached;

  try {
    const url = `${DRIVING_URL}/${coordsStr}?overview=full&geometries=geojson&steps=false`;
    const response = await axios.get(url, { timeout: 6000, headers: ROUTING_HEADERS });
    const route = response.data?.routes?.[0];
    if (route) {
      const result = {
        coordinates: route.geometry.coordinates,
        km: route.distance / 1000,
        hopKm: (route.legs || []).map((leg) => leg.distance / 1000),
      };
      setCache(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn(`OSRM road path failed: ${err.message}`);
  }
  return null;
}

/**
 * A road path through a bus trip's stops, for routes with no mapped path.
 * A stop recorded on the far side of a divided road makes the router drive
 * round in a loop to reach it, so such stops are left out of the drawing.
 */
async function getBusRoadPath(stops) {
  // The public server limits how many points one request may carry
  const step = Math.ceil((stops.length || 1) / 80);
  let kept = stops.filter((_, i) => i % step === 0 || i === stops.length - 1);
  let result = await getRoadPath(kept);

  for (let pass = 0; pass < 2 && result; pass += 1) {
    const straight = (a, b) => haversineDistance(a.lat, a.lon, b.lat, b.lon);
    const looping = new Set(
      result.hopKm
        .map((km, i) => (km > straight(kept[i], kept[i + 1]) * 2 + 0.25 ? i + 1 : -1))
        .filter((i) => i > 0 && i < kept.length - 1)
    );
    if (!looping.size) break;
    const fewer = kept.filter((_, i) => !looping.has(i));
    const retry = await getRoadPath(fewer);
    if (!retry || retry.km >= result.km) break;
    kept = fewer;
    result = retry;
  }
  return result;
}

module.exports = {
  getOsrmRoute,
  getRoadPath,
  getBusRoadPath,
  haversineDistance,
  generateFallbackGeometry
};
