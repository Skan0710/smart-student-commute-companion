const axios = require('axios');
const { geocodingRepository } = require('../repositories');
const { db } = require('../db/database');

// Mumbai Landmark / College / Hub instant lookup table
const MUMBAI_KNOWN_LOCATIONS = {
  'dj sanghvi': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'd j sanghvi': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'd. j. sanghvi': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'd.j. sanghvi': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'sanghvi': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'sanghvi college': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering (DJSCE), Vile Parle West, Mumbai' },
  'djsce': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering, Vile Parle West, Mumbai' },
  'd.j.s.c.e': { lat: 19.1075, lon: 72.8372, display_name: 'D. J. Sanghvi College of Engineering, Vile Parle West, Mumbai' },
  'svkm': { lat: 19.1030, lon: 72.8370, display_name: 'SVKM Campus, Vile Parle West, Mumbai' },
  'mukesh patel': { lat: 19.1078, lon: 72.8365, display_name: 'Mukesh Patel School of Technology (MPSTME), Vile Parle, Mumbai' },
  'iit bombay': { lat: 19.1334, lon: 72.9133, display_name: 'IIT Bombay, Powai, Mumbai' },
  'iit bombay powai': { lat: 19.1334, lon: 72.9133, display_name: 'IIT Bombay, Powai, Mumbai' },
  'powai': { lat: 19.1197, lon: 72.9051, display_name: 'Powai, Mumbai' },
  'vjti': { lat: 19.0223, lon: 72.8561, display_name: 'VJTI College, Matunga, Mumbai' },
  'vjti matunga': { lat: 19.0223, lon: 72.8561, display_name: 'VJTI College, Matunga, Mumbai' },
  'matunga': { lat: 19.0270, lon: 72.8540, display_name: 'Matunga, Mumbai' },
  'ruia': { lat: 19.0238, lon: 72.8524, display_name: 'Ramnarain Ruia College, Matunga, Mumbai' },
  'ruia college': { lat: 19.0238, lon: 72.8524, display_name: 'Ramnarain Ruia College, Matunga, Mumbai' },
  'nmims': { lat: 19.1025, lon: 72.8375, display_name: 'NMIMS / Mithibai, Vile Parle West, Mumbai' },
  'mithibai': { lat: 19.1025, lon: 72.8375, display_name: 'Mithibai College, Vile Parle West, Mumbai' },
  'vile parle': { lat: 19.0999, lon: 72.8439, display_name: 'Vile Parle, Mumbai' },
  'spit': { lat: 19.1232, lon: 72.8361, display_name: 'SPIT / Bhavans Campus, Andheri West, Mumbai' },
  'bhavans andheri': { lat: 19.1232, lon: 72.8361, display_name: 'Bhavans Campus, Andheri West, Mumbai' },
  'hr college': { lat: 18.9310, lon: 72.8275, display_name: 'HR College of Commerce, Churchgate, Mumbai' },
  'kc college': { lat: 18.9310, lon: 72.8275, display_name: 'KC College, Churchgate, Mumbai' },
  'churchgate': { lat: 18.9322, lon: 72.8264, display_name: 'Churchgate, Mumbai' },
  'st xaviers': { lat: 18.9430, lon: 72.8315, display_name: "St. Xavier's College, Fort, Mumbai" },
  'st xaviers college': { lat: 18.9430, lon: 72.8315, display_name: "St. Xavier's College, Fort, Mumbai" },
  'csmt': { lat: 18.9400, lon: 72.8354, display_name: 'Chhatrapati Shivaji Maharaj Terminus (CSMT), Mumbai' },
  'andheri': { lat: 19.1197, lon: 72.8464, display_name: 'Andheri, Mumbai' },
  'andheri east': { lat: 19.1165, lon: 72.8575, display_name: 'Andheri East, Mumbai' },
  'andheri west': { lat: 19.1306, lon: 72.8344, display_name: 'Andheri West, Mumbai' },
  'borivali': { lat: 19.2294, lon: 72.8567, display_name: 'Borivali, Mumbai' },
  'borivali west': { lat: 19.2294, lon: 72.8467, display_name: 'Borivali West, Mumbai' },
  'dadar': { lat: 19.0178, lon: 72.8432, display_name: 'Dadar, Mumbai' },
  'bandra': { lat: 19.0544, lon: 72.8406, display_name: 'Bandra, Mumbai' },
  'ghatkopar': { lat: 19.0864, lon: 72.9081, display_name: 'Ghatkopar, Mumbai' },
  'kurla': { lat: 19.0657, lon: 72.8794, display_name: 'Kurla, Mumbai' },
  'thane': { lat: 19.1860, lon: 72.9757, display_name: 'Thane, Mumbai' },
  'goregaon': { lat: 19.1646, lon: 72.8494, display_name: 'Goregaon, Mumbai' },
  'malad': { lat: 19.1866, lon: 72.8486, display_name: 'Malad, Mumbai' },
  'kandivali': { lat: 19.2045, lon: 72.8522, display_name: 'Kandivali, Mumbai' },
  'versova': { lat: 19.1317, lon: 72.8174, display_name: 'Versova, Andheri West, Mumbai' },
  'versova metro': { lat: 19.1317, lon: 72.8174, display_name: 'Versova Metro Station, Mumbai' },
  'dn nagar': { lat: 19.1306, lon: 72.8344, display_name: 'D.N. Nagar Metro Station, Mumbai' },
  'd.n. nagar': { lat: 19.1306, lon: 72.8344, display_name: 'D.N. Nagar Metro Station, Mumbai' },
  'bkc': { lat: 19.0645, lon: 72.8680, display_name: 'Bandra Kurla Complex (BKC), Mumbai' },
  'seepz': { lat: 19.1228, lon: 72.8744, display_name: 'SEEPZ, Andheri East, Mumbai' },
  'dahisar': { lat: 19.2568, lon: 72.8601, display_name: 'Dahisar, Mumbai' },
  'kalyan': { lat: 19.2364, lon: 73.1302, display_name: 'Kalyan, Mumbai Suburban' },
  'dombivli': { lat: 19.2184, lon: 73.0867, display_name: 'Dombivli, Mumbai Suburban' },
  'vashi': { lat: 19.0645, lon: 72.9978, display_name: 'Vashi, Navi Mumbai' },
  'panvel': { lat: 18.9894, lon: 73.1215, display_name: 'Panvel, Navi Mumbai' },
  'chembur': { lat: 19.0624, lon: 72.9029, display_name: 'Chembur, Mumbai' }
};

/**
 * Geocodes an area query to { lat, lon, display_name }
 * 1. Checks local Mumbai lookup
 * 2. Checks real Mumbai GTFS stops database (7,500+ stops)
 * 3. Checks SQLite cache
 * 4. Queries OpenStreetMap Nominatim with Mumbai bounding box
 */
async function geocodeArea(query) {
  if (!query || typeof query !== 'string') {
    throw new Error('Valid query string is required for geocoding');
  }

  const normalized = query.trim().toLowerCase();
  const cleanNormalized = normalized.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const collapsedNormalized = cleanNormalized.replace(/\s+/g, '');

  // 1. Direct match in local dictionary
  if (MUMBAI_KNOWN_LOCATIONS[normalized]) {
    return MUMBAI_KNOWN_LOCATIONS[normalized];
  }
  if (MUMBAI_KNOWN_LOCATIONS[cleanNormalized]) {
    return MUMBAI_KNOWN_LOCATIONS[cleanNormalized];
  }
  if (MUMBAI_KNOWN_LOCATIONS[collapsedNormalized]) {
    return MUMBAI_KNOWN_LOCATIONS[collapsedNormalized];
  }

  // Whole-word match in local dictionary, most specific name first
  // ("andheri east station" is Andheri East; "cooper hospital" is not SPIT).
  const clean = s => s.replace(/[^a-z0-9]+/g, ' ').trim();
  const padded = ` ${cleanNormalized} `;
  let best = null;
  for (const [key, val] of Object.entries(MUMBAI_KNOWN_LOCATIONS)) {
    const cleanKey = clean(key);
    if (collapsedNormalized === cleanKey.replace(/ /g, '')) return val;
    if (padded.includes(` ${cleanKey} `) && (!best || cleanKey.length > best.length)) {
      best = { length: cleanKey.length, val };
    }
  }
  if (best) return best.val;

  // 2. Direct match in Real Mumbai GTFS stops database
  try {
    const words = cleanNormalized.split(/\s+/).filter(w => w.length > 2);
    if (words.length > 0) {
      const firstWord = words[0];
      const match = db.prepare(`
        SELECT stop_name, stop_lat, stop_lon
        FROM gtfs_stops
        WHERE stop_name LIKE ?
        LIMIT 1
      `).get(`%${firstWord}%`);

      if (match && match.stop_lat && match.stop_lon) {
        return {
          lat: match.stop_lat,
          lon: match.stop_lon,
          display_name: `${match.stop_name}, Mumbai`
        };
      }
    }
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

  // 4. Query Nominatim (with Mumbai bounding box [72.75, 18.85, 73.15, 19.35])
  try {
    const url = 'https://nominatim.openstreetmap.org/search';
    const searchQuery = normalized.includes('mumbai') ? normalized : `${normalized}, Mumbai, India`;
    const response = await axios.get(url, {
      params: {
        q: searchQuery,
        format: 'json',
        limit: 1,
        addressdetails: 1,
        viewbox: '72.75,19.35,73.15,18.85',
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

  // Fallback if not found: Default to central Mumbai
  return {
    lat: 19.0760,
    lon: 72.8777,
    display_name: `${query} (Estimated Mumbai Area)`
  };
}

module.exports = {
  geocodeArea,
  MUMBAI_KNOWN_LOCATIONS
};
