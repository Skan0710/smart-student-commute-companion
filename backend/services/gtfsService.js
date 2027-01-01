
// Major Mumbai Suburban Railway (Western & Central) and Metro Line 1 Stations
const MUMBAI_RAILWAY_STATIONS = [
  // Western Railway (WR)
  { id: 'STN_CHURCHGATE', name: 'Churchgate', line: 'WR', lineName: 'Western Railway', lat: 18.9322, lon: 72.8264, seq: 1 },
  { id: 'STN_MARINE_LINES', name: 'Marine Lines', line: 'WR', lineName: 'Western Railway', lat: 18.9442, lon: 72.8242, seq: 2 },
  { id: 'STN_CHARNI_ROAD', name: 'Charni Road', line: 'WR', lineName: 'Western Railway', lat: 18.9515, lon: 72.8188, seq: 3 },
  { id: 'STN_GRANT_ROAD', name: 'Grant Road', line: 'WR', lineName: 'Western Railway', lat: 18.9632, lon: 72.8159, seq: 4 },
  { id: 'STN_MUMBAI_CENTRAL', name: 'Mumbai Central', line: 'WR', lineName: 'Western Railway', lat: 18.9712, lon: 72.8193, seq: 5 },
  { id: 'STN_MAHALAXMI', name: 'Mahalaxmi', line: 'WR', lineName: 'Western Railway', lat: 18.9827, lon: 72.8236, seq: 6 },
  { id: 'STN_LOWER_PAREL', name: 'Lower Parel', line: 'WR', lineName: 'Western Railway', lat: 18.9954, lon: 72.8302, seq: 7 },
  { id: 'STN_PRABHADEVI', name: 'Prabhadevi', line: 'WR', lineName: 'Western Railway', lat: 19.0112, lon: 72.8375, seq: 8 },
  { id: 'STN_DADAR_WR', name: 'Dadar (Western)', line: 'WR', lineName: 'Western Railway', lat: 19.0178, lon: 72.8432, seq: 9 },
  { id: 'STN_MATUNGA_ROAD', name: 'Matunga Road', line: 'WR', lineName: 'Western Railway', lat: 19.0274, lon: 72.8451, seq: 10 },
  { id: 'STN_MAHIM', name: 'Mahim', line: 'WR', lineName: 'Western Railway', lat: 19.0409, lon: 72.8417, seq: 11 },
  { id: 'STN_BANDRA', name: 'Bandra', line: 'WR', lineName: 'Western Railway', lat: 19.0544, lon: 72.8406, seq: 12 },
  { id: 'STN_KHAR_ROAD', name: 'Khar Road', line: 'WR', lineName: 'Western Railway', lat: 19.0699, lon: 72.8394, seq: 13 },
  { id: 'STN_SANTACRUZ', name: 'Santacruz', line: 'WR', lineName: 'Western Railway', lat: 19.0827, lon: 72.8415, seq: 14 },
  { id: 'STN_VILE_PARLE', name: 'Vile Parle', line: 'WR', lineName: 'Western Railway', lat: 19.0999, lon: 72.8439, seq: 15 },
  { id: 'STN_ANDHERI', name: 'Andheri', line: 'WR', lineName: 'Western Railway', lat: 19.1197, lon: 72.8464, seq: 16 },
  { id: 'STN_JOGESHWARI', name: 'Jogeshwari', line: 'WR', lineName: 'Western Railway', lat: 19.1362, lon: 72.8488, seq: 17 },
  { id: 'STN_RAM_MANDIR', name: 'Ram Mandir', line: 'WR', lineName: 'Western Railway', lat: 19.1517, lon: 72.8491, seq: 18 },
  { id: 'STN_GOREGAON', name: 'Goregaon', line: 'WR', lineName: 'Western Railway', lat: 19.1646, lon: 72.8494, seq: 19 },
  { id: 'STN_MALAD', name: 'Malad', line: 'WR', lineName: 'Western Railway', lat: 19.1866, lon: 72.8486, seq: 20 },
  { id: 'STN_KANDIVALI', name: 'Kandivali', line: 'WR', lineName: 'Western Railway', lat: 19.2045, lon: 72.8522, seq: 21 },
  { id: 'STN_BORIVALI', name: 'Borivali', line: 'WR', lineName: 'Western Railway', lat: 19.2294, lon: 72.8567, seq: 22 },
  { id: 'STN_DAHISAR', name: 'Dahisar', line: 'WR', lineName: 'Western Railway', lat: 19.2501, lon: 72.8592, seq: 23 },
  { id: 'STN_MIRA_ROAD', name: 'Mira Road', line: 'WR', lineName: 'Western Railway', lat: 19.2809, lon: 72.8560, seq: 24 },
  { id: 'STN_BHAYANDAR', name: 'Bhayandar', line: 'WR', lineName: 'Western Railway', lat: 19.3023, lon: 72.8519, seq: 25 },
  { id: 'STN_VASAI_ROAD', name: 'Vasai Road', line: 'WR', lineName: 'Western Railway', lat: 19.3820, lon: 72.8322, seq: 26 },
  { id: 'STN_VIRAR', name: 'Virar', line: 'WR', lineName: 'Western Railway', lat: 19.4674, lon: 72.8115, seq: 27 },

  // Central Railway (CR)
  { id: 'STN_CSMT', name: 'CSMT', line: 'CR', lineName: 'Central Railway', lat: 18.9400, lon: 72.8354, seq: 1 },
  { id: 'STN_BYCULLA', name: 'Byculla', line: 'CR', lineName: 'Central Railway', lat: 18.9774, lon: 72.8336, seq: 2 },
  { id: 'STN_DADAR_CR', name: 'Dadar (Central)', line: 'CR', lineName: 'Central Railway', lat: 19.0180, lon: 72.8435, seq: 3 },
  { id: 'STN_KURLA', name: 'Kurla', line: 'CR', lineName: 'Central Railway', lat: 19.0657, lon: 72.8794, seq: 4 },
  { id: 'STN_GHATKOPAR_CR', name: 'Ghatkopar', line: 'CR', lineName: 'Central Railway', lat: 19.0864, lon: 72.9081, seq: 5 },
  { id: 'STN_VIKHROLI', name: 'Vikhroli', line: 'CR', lineName: 'Central Railway', lat: 19.1106, lon: 72.9288, seq: 6 },
  { id: 'STN_KANJURMARG', name: 'Kanjurmarg', line: 'CR', lineName: 'Central Railway', lat: 19.1302, lon: 72.9351, seq: 7 },
  { id: 'STN_BHANDUP', name: 'Bhandup', line: 'CR', lineName: 'Central Railway', lat: 19.1438, lon: 72.9372, seq: 8 },
  { id: 'STN_THANE', name: 'Thane', line: 'CR', lineName: 'Central Railway', lat: 19.1860, lon: 72.9757, seq: 9 },

  // Metro Line 1 (Versova - Ghatkopar)
  { id: 'METRO_VERSOVA', name: 'Versova Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1317, lon: 72.8174, seq: 1 },
  { id: 'METRO_DN_NAGAR', name: 'D.N. Nagar Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1306, lon: 72.8288, seq: 2 },
  { id: 'METRO_AZAD_NAGAR', name: 'Azad Nagar Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1278, lon: 72.8369, seq: 3 },
  { id: 'METRO_ANDHERI', name: 'Andheri Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1197, lon: 72.8464, seq: 4 },
  { id: 'METRO_WEH', name: 'WEH Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1165, lon: 72.8575, seq: 5 },
  { id: 'METRO_CHAKALA', name: 'Chakala Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1114, lon: 72.8653, seq: 6 },
  { id: 'METRO_MAROL_NAKA', name: 'Marol Naka Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1090, lon: 72.8830, seq: 7 },
  { id: 'METRO_SAKI_NAKA', name: 'Saki Naka Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.1037, lon: 72.8878, seq: 8 },
  { id: 'METRO_GHATKOPAR', name: 'Ghatkopar Metro', line: 'M1', lineName: 'Metro Line 1', lat: 19.0864, lon: 72.9081, seq: 9 }
];

const { db } = require('../db/database');
const { haversineDistance } = require('./routingService');
const rail = require('./railNetworkService');
const { busFare, ticketRides, meterFare } = require('./fareService');
const { findJourneyOptions, sharedVehicle } = require('./railOptionsService');

/** The feed's rail and metro coordinates are approximate (some by a kilometre); use the real ones. */
function stationPosition(stopId, lat, lon) {
  const station = rail.getStation(stopId);
  return station ? { lat: station.lat, lon: station.lon } : { lat, lon };
}

// Straight-line walking to and from the stops, both ends together
const MAX_DIRECT_WALK_METRES = 3000;

// The BEST timetable has rides faster than any bus in Mumbai traffic (one implies
// 300 km/h), so no bus is taken to average more than this between its stops
const MAX_BUS_KMH = 15;

/** The timetabled minutes of a bus ride, or longer when those are not possible. */
function busRideMinutes(scheduled, stops) {
  const km = stops.slice(1).reduce((total, stop, i) => total + haversineDistance(stops[i].lat, stops[i].lon, stop.lat, stop.lon), 0);
  return Math.max(scheduled, Math.ceil((km / MAX_BUS_KMH) * 60));
}

/**
 * 1. findNearbyStops(lat, lon, radiusMeters)
 * Finds GTFS stops near coordinates within radiusMeters (default 3000m)
 */
function findNearbyStops(lat, lon, radiusMeters = 3500) {
  const radiusKm = radiusMeters / 1000;
  // Bounding box approximate filter first (1 deg lat ~ 111 km, 1 deg lon ~ 105 km in Mumbai)
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / 105;

  const candidateStops = db.prepare(`
    SELECT stop_id, stop_name, stop_lat, stop_lon, location_type
    FROM gtfs_stops
    WHERE stop_lat BETWEEN ? AND ?
      AND stop_lon BETWEEN ? AND ?
  `).all(lat - latDelta, lat + latDelta, lon - lonDelta, lon + lonDelta);

  // Calculate exact haversine distance and sort
  const results = candidateStops
    .map(row => {
      const position = stationPosition(row.stop_id, row.stop_lat, row.stop_lon);
      const stop = { ...row, stop_lat: position.lat, stop_lon: position.lon };
      const distKm = haversineDistance(lat, lon, stop.stop_lat, stop.stop_lon);
      return {
        ...stop,
        distanceMeters: Math.round(distKm * 1000)
      };
    })
    .filter(stop => stop.distanceMeters <= radiusMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  // If no stops in radius, find the single closest stop in Mumbai
  if (results.length === 0) {
    const allStops = db.prepare('SELECT stop_id, stop_name, stop_lat, stop_lon FROM gtfs_stops').all();
    const nearest = allStops
      .map(s => ({
        ...s,
        distanceMeters: Math.round(haversineDistance(lat, lon, s.stop_lat, s.stop_lon) * 1000)
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters)[0];

    if (nearest) results.push(nearest);
  }

  return results;
}

/**
 * 2. findRoutesServingStops(stopIds)
 * Returns distinct routes that stop at the given stop IDs
 */
function findRoutesServingStops(stopIds) {
  if (!stopIds || stopIds.length === 0) return [];

  const placeholders = stopIds.map(() => '?').join(',');
  const query = `
    SELECT DISTINCT r.route_id, r.agency_id, r.route_short_name, r.route_long_name, r.route_type, r.route_color, a.agency_name
    FROM gtfs_routes r
    JOIN gtfs_agency a ON r.agency_id = a.agency_id
    JOIN gtfs_trips t ON r.route_id = t.route_id
    JOIN gtfs_stop_times st ON t.trip_id = st.trip_id
    WHERE st.stop_id IN (${placeholders})
  `;

  return db.prepare(query).all(...stopIds);
}

/**
 * 3. findTrips(routeIds, timeWindow)
 * Finds scheduled trips for routeIds operating around the given time
 */
function findTrips(routeIds, timeWindow = '08:00:00') {
  if (!routeIds || routeIds.length === 0) return [];
  const placeholders = routeIds.map(() => '?').join(',');

  const query = `
    SELECT t.trip_id, t.route_id, t.trip_headsign, t.direction_id,
           MIN(st.departure_time) as first_dep,
           MAX(st.arrival_time) as last_arr
    FROM gtfs_trips t
    JOIN gtfs_stop_times st ON t.trip_id = st.trip_id
    WHERE t.route_id IN (${placeholders})
    GROUP BY t.trip_id
    ORDER BY first_dep ASC
    LIMIT 50
  `;

  return db.prepare(query).all(...routeIds);
}

/**
 * Helper to parse time string HH:MM into minutes from midnight
 */
function timeToMinutes(timeStr) {
  if (!timeStr) return 480; // default 8:00 AM
  const parts = timeStr.split(':');
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1] || '0', 10);
}

function minutesToTime(mins) {
  const ofDay = ((mins % 1440) + 1440) % 1440; // a long trip can start the day before
  const h = Math.floor(ofDay / 60);
  const m = Math.floor(ofDay % 60);
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${pad(displayH)}:${pad(m)} ${ampm}`;
}

/** When to leave for an arrival written like "09:00 AM". */
function departureFor(arrivalLabel, durationMinutes) {
  const [, h, m, half] = /(\d+):(\d+)\s*(AM|PM)/.exec(arrivalLabel);
  return minutesToTime((Number(h) % 12) * 60 + Number(m) + (half === 'PM' ? 720 : 0) - durationMinutes);
}

const at = (stop) => ({ lat: stop.stop_lat, lon: stop.stop_lon });
const kmBetween = (a, b) => haversineDistance(a.lat, a.lon, b.lat, b.lon);
const walkMinutes = (km) => Math.round(km * 13.5);

/** Minutes between the two stations of a train or metro trip, or null if unknown. */
function railRideMinutes(trip) {
  const from = rail.getStation(trip.orig_stop_id);
  const to = rail.getStation(trip.dest_stop_id);
  if (!from || !to || from.line !== to.line || from.index === to.index) return null;
  return /_FAST$/.test(trip.route_id)
    ? rail.fastMinutesBetween(from.line, from.index, to.index)
    : rail.minutesBetween(from.line, from.index, to.index);
}

/** How to draw a single-line trip: walk, ride, walk. */
function directPathLegs(originCoords, destCoords, mode, trip, tripStations) {
  const board = { lat: trip.orig_stop_lat, lon: trip.orig_stop_lon };
  const alight = { lat: trip.dest_stop_lat, lon: trip.dest_stop_lon };
  const from = rail.getStation(trip.orig_stop_id);
  const to = rail.getStation(trip.dest_stop_id);
  const ride = { mode, from: board, to: alight };
  if (from && to && from.line === to.line) {
    ride.rail = { line: from.line, fromIndex: from.index, toIndex: to.index };
  } else if (mode === 'bus') {
    ride.bus = { ref: trip.route_short_name, stops: tripStations };
  } else {
    ride.via = tripStations;
  }
  return [{ mode: 'walk', from: originCoords, to: board }, ride, { mode: 'walk', from: alight, to: destCoords }];
}

/** One rail or metro ride between two stations of a line, ready to use in a journey. */
function railRide(lineKey, board, alight) {
  const line = rail.getLine(lineKey);
  const track = rail.trackBetween(lineKey, board.index, alight.index);
  const km = +rail.pathKm(track.coordinates).toFixed(2);
  const minutes = rail.minutesBetween(lineKey, board.index, alight.index);
  const [{ fare }] = ticketRides([{
    mode: line.mode,
    line: lineKey,
    km,
    fromIndex: board.index,
    toIndex: alight.index,
    stations: [line.stations[board.index]?.name, line.stations[alight.index]?.name],
  }]);
  return {
    mode: line.mode,
    lineName: line.name,
    stations: track.stations,
    fare,
    minutes,
    km,
    leg: {
      type: 'TRANSIT',
      description: `Board ${line.name} at ${board.name}, get off at ${alight.name}`,
      from: board.name,
      to: alight.name,
      agency: line.name,
      routeShortName: line.name,
      mode: line.mode,
      fareRupees: fare,
      distanceKm: km,
      durationMinutes: minutes
    },
    path: {
      mode: line.mode,
      from: { lat: board.lat, lon: board.lon },
      to: { lat: alight.lat, lon: alight.lon },
      rail: { line: lineKey, fromIndex: board.index, toIndex: alight.index }
    }
  };
}

function walkStep(from, to, fromName, toName, type = 'WALK', minimumMinutes = 0) {
  const km = +kmBetween(from, to).toFixed(2);
  const minutes = Math.max(minimumMinutes, walkMinutes(km));
  return {
    minutes,
    km,
    leg: {
      type,
      description:
        type !== 'TRANSFER' ? `Walk to ${toName}` : fromName === toName ? `Change trains at ${toName}` : `Change from ${fromName} to ${toName}`,
      from: fromName,
      to: toName,
      distanceKm: km,
      durationMinutes: minutes,
      mode: 'walk'
    },
    path: { mode: 'walk', from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon } }
  };
}

/** Assembles walk and ride steps into a candidate shaped like the others. */
function journeyCandidate({ id, title, subtitle, steps, rides, targetArrivalMin }) {
  const walks = steps.filter((s) => s.leg.mode === 'walk');
  const duration = steps.reduce((total, s) => total + s.minutes, 0) + 5; // platform buffer
  return {
    id,
    title,
    subtitle,
    primaryMode: rides[0].mode,
    modesIncluded: Array.from(new Set([...rides.map((r) => r.mode), 'walk'])),
    durationMinutes: duration,
    walkingDurationMinutes: walks.reduce((total, s) => total + s.minutes, 0),
    totalWalkingDistanceKm: +walks.reduce((total, s) => total + s.km, 0).toFixed(2),
    fareRupees: rides.reduce((total, r) => total + r.fare, 0),
    transfers: rides.length - 1,
    estimatedDeparture: minutesToTime(targetArrivalMin - duration),
    estimatedArrival: minutesToTime(targetArrivalMin),
    legs: steps.map((s) => s.leg),
    stopsCount: rides.reduce((total, r) => total + r.stations.length, 0),
    transitStations: rides.flatMap((r) => r.stations),
    sourceLabel: 'Scheduled lines, estimated change',
    pathLegs: steps.map((s) => s.path)
  };
}

/**
 * Replace a candidate's straight-line walk estimates with the lengths of the
 * footpaths drawn for it.
 *
 * @param {object} candidate - one leg per pathLeg
 * @param {Array<number|null>} walkKm - per leg; null where there is nothing to measure
 */
function withMeasuredWalks(candidate, walkKm) {
  if (candidate.legs.length !== walkKm.length) return candidate;
  let addedMinutes = 0;
  const legs = candidate.legs.map((leg, i) => {
    if (leg.mode !== 'walk' || walkKm[i] === null) return leg;
    const km = +walkKm[i].toFixed(2);
    // Changing lines takes its time however short the walk is
    const minutes = Math.max(leg.type === 'TRANSFER' ? rail.INTERCHANGE_MINUTES : 0, walkMinutes(km));
    addedMinutes += minutes - leg.durationMinutes;
    return {
      ...leg,
      description: leg.description.replace(/\([\d.]+ km\)/, `(${km} km)`),
      distanceKm: km,
      durationMinutes: minutes
    };
  });
  const walks = legs.filter((leg) => leg.mode === 'walk');
  const durationMinutes = candidate.durationMinutes + addedMinutes;
  return {
    ...candidate,
    legs,
    durationMinutes,
    walkingDurationMinutes: walks.reduce((total, leg) => total + leg.durationMinutes, 0),
    totalWalkingDistanceKm: +walks.reduce((total, leg) => total + leg.distanceKm, 0).toFixed(2),
    estimatedDeparture: departureFor(candidate.estimatedArrival, durationMinutes)
  };
}

// A journey that rides much further than the crow flies is not worth offering
const MAX_DETOUR = 1.8;

/** A shared rickshaw or taxi between a place and a station. */
function sharedStep(from, to, fromName, toName, link) {
  const vehicle = sharedVehicle(from);
  const km = +link.km.toFixed(2);
  return {
    minutes: link.minutes,
    km,
    leg: {
      type: 'ROAD',
      description: `Shared ${vehicle} from ${fromName} to ${toName} (fare and time are estimates)`,
      from: fromName,
      to: toName,
      distanceKm: km,
      durationMinutes: link.minutes,
      fareRupees: link.fare,
      fareApprox: true,
      mode: 'auto'
    },
    path: { mode: 'auto', from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon } }
  };
}

/** The train and metro ways of making the trip that involve a change or a shared ride. */
function findRailOptionCandidates({ originCoords, destCoords, allowedModes, targetArrivalMin }) {
  const modes = ['train', 'metro'].filter((m) => allowedModes.includes(m));
  if (!modes.length || kmBetween(originCoords, destCoords) <= 1.5) return [];

  const options = findJourneyOptions(originCoords, destCoords, { modes, allowShared: allowedModes.includes('auto') });
  return options.map((option) => {
    const rides = option.rides.map((r) => {
      const ride = railRide(r.line, r.board, r.alight);
      const ticketNote = r.onSameTicket ? { fareNote: 'Same ticket as the ride before' } : {};
      return { ...ride, fare: r.fare, leg: { ...ride.leg, fareRupees: r.fare, ...ticketNote } };
    });
    const first = option.rides[0].board;
    const last = option.rides[option.rides.length - 1].alight;
    const shortName = (station) => station.name.replace(/ (Metro )?Station.*| Metro$/g, '');

    const steps = [
      option.access.kind === 'shared'
        ? sharedStep(originCoords, first, 'Origin', first.name, option.access)
        : walkStep(originCoords, first, 'Origin', first.name)
    ];
    option.rides.forEach((r, i) => {
      if (i > 0) {
        const previous = option.rides[i - 1].alight;
        steps.push(walkStep(previous, r.board, previous.name, r.board.name, 'TRANSFER', rail.INTERCHANGE_MINUTES));
      }
      steps.push(rides[i]);
    });
    steps.push(
      option.egress.kind === 'shared'
        ? sharedStep(last, destCoords, last.name, 'Destination College', option.egress)
        : walkStep(last, destCoords, last.name, 'Destination College')
    );

    const sharedName = (place) => (sharedVehicle(place) === 'taxi' ? 'Shared Taxi' : 'Shared Rickshaw');
    const names = [
      option.access.kind === 'shared' && sharedName(originCoords),
      ...option.rides.map((r) => r.lineName.replace(/(?<!Metro) Line$/, '')),
      option.egress.kind === 'shared' && sharedName(last)
    ].filter((name, i, all) => name && name !== all[i - 1]);
    const changes = option.changes ? ` (${option.changes} Change${option.changes > 1 ? 's' : ''})` : '';

    const candidate = journeyCandidate({
      id: `route-option-${option.access.kind}-${option.rides.map((r) => `${r.line}-${r.board.index}-${r.alight.index}`).join('-')}-${option.egress.kind}`,
      title: `${names.join(' + ')}${changes}`,
      subtitle: [first, ...option.rides.slice(1).map((r) => r.board), last].map(shortName).join(' → '),
      steps,
      rides,
      targetArrivalMin
    });
    const shared = [option.access, option.egress].filter((link) => link.kind === 'shared');
    return {
      ...candidate,
      fareRupees: option.fare,
      transfers: option.changes,
      modesIncluded: shared.length ? [...candidate.modesIncluded, 'auto'] : candidate.modesIncluded,
      sourceLabel: shared.length ? 'Scheduled lines, estimated shared ride' : candidate.sourceLabel
    };
  });
}

/** The quickest "train or metro, then a real BEST or municipal bus" journey, if one exists. */
function findRailThenBusCandidate({ originCoords, destCoords, allowedModes, targetArrivalMin, destNearbyStops }) {
  const modes = ['train', 'metro'].filter((m) => allowedModes.includes(m));
  const directKm = kmBetween(originCoords, destCoords);
  if (!modes.length || !allowedModes.includes('bus') || directKm <= 3) return null;

  const stations = rail.listStations().filter((s) => modes.includes(s.mode));
  const boardable = stations.filter((s) => kmBetween(originCoords, s) <= 2.5);
  const destStops = destNearbyStops.filter((s) => s.distanceMeters <= 700).slice(0, 40);
  if (!boardable.length || !destStops.length) return null;

  // Stations near the college that one of the boardable lines reaches
  const hubs = stations
    .filter((s) => {
      const km = kmBetween(s, destCoords);
      return km > 1 && km <= 8 && boardable.some((b) => b.line === s.line && b.index !== s.index);
    })
    .sort((a, b) => kmBetween(a, destCoords) - kmBetween(b, destCoords))
    .slice(0, 6);

  let best = null;
  for (const hub of hubs) {
    const board = boardable
      .filter((b) => b.line === hub.line && b.index !== hub.index)
      .sort((a, b) => kmBetween(originCoords, a) - kmBetween(originCoords, b))[0];
    const hubStops = findNearbyStops(hub.lat, hub.lon, 450)
      .filter((s) => s.distanceMeters <= 450 && !rail.getStation(s.stop_id))
      .slice(0, 40);
    if (!hubStops.length) continue;

    const oPlaceholders = hubStops.map(() => '?').join(',');
    const dPlaceholders = destStops.map(() => '?').join(',');
    const trip = db.prepare(`
      SELECT t.trip_id, r.route_short_name, r.agency_id, a.agency_name,
             st1.stop_id as from_id, st2.stop_id as to_id,
             st1.stop_sequence as from_seq, st2.stop_sequence as to_seq,
             st1.departure_time as dep_time, st2.arrival_time as arr_time
      FROM gtfs_stop_times st1
      JOIN gtfs_stop_times st2 ON st1.trip_id = st2.trip_id AND st1.stop_sequence < st2.stop_sequence
      JOIN gtfs_trips t ON st1.trip_id = t.trip_id
      JOIN gtfs_routes r ON t.route_id = r.route_id
      JOIN gtfs_agency a ON r.agency_id = a.agency_id
      WHERE r.route_type = 3 AND st1.stop_id IN (${oPlaceholders}) AND st2.stop_id IN (${dPlaceholders})
      ORDER BY (st2.stop_sequence - st1.stop_sequence) ASC
      LIMIT 1
    `).get(...hubStops.map((s) => s.stop_id), ...destStops.map((s) => s.stop_id));
    if (!trip) continue;

    const busFrom = hubStops.find((s) => s.stop_id === trip.from_id);
    const busTo = destStops.find((s) => s.stop_id === trip.to_id);
    const stops = db.prepare(`
      SELECT s.stop_name as name, s.stop_lat as lat, s.stop_lon as lon
      FROM gtfs_stop_times st JOIN gtfs_stops s ON st.stop_id = s.stop_id
      WHERE st.trip_id = ? AND st.stop_sequence BETWEEN ? AND ?
      ORDER BY st.stop_sequence ASC
    `).all(trip.trip_id, trip.from_seq, trip.to_seq);

    const km = +stops.slice(1).reduce((total, stop, i) => total + kmBetween(stops[i], stop), 0).toFixed(2);
    if ((kmBetween(originCoords, board) + kmBetween(board, hub) + km) / directKm > MAX_DETOUR) continue;

    const scheduled = timeToMinutes(trip.arr_time) - timeToMinutes(trip.dep_time);
    const busMinutes = busRideMinutes(scheduled > 0 ? scheduled : Math.round(km * 3), stops);
    const busName = `Bus ${trip.route_short_name}`;
    const { fare, approximate, note } = busFare(trip.agency_id, km, {
      routeName: trip.route_short_name,
      ends: [stops[0], stops[stops.length - 1]],
    });
    const ride = railRide(hub.line, board, hub);
    const busRide = {
      mode: 'bus',
      fare,
      km,
      minutes: busMinutes,
      stations: stops,
      lineName: busName,
      leg: {
        type: 'TRANSIT',
        description: `Board ${busName} at ${busFrom.stop_name}, get off at ${busTo.stop_name}`,
        from: busFrom.stop_name,
        to: busTo.stop_name,
        agency: trip.agency_name,
        routeShortName: trip.route_short_name,
        mode: 'bus',
        fareRupees: fare,
        fareApprox: approximate,
        fareNote: note,
        distanceKm: km,
        durationMinutes: busMinutes
      },
      path: { mode: 'bus', from: at(busFrom), to: at(busTo), bus: { ref: trip.route_short_name, stops } }
    };

    const candidate = journeyCandidate({
      id: `route-transfer-${hub.line}-${board.index}-${hub.index}-${trip.route_short_name}`.toLowerCase(),
      title: `${ride.lineName} + ${busName} (1 Transfer)`,
      subtitle: `${board.name} → ${hub.name} → ${busTo.stop_name}`,
      steps: [
        walkStep(originCoords, board, 'Origin', board.name),
        ride,
        walkStep(hub, at(busFrom), hub.name, busFrom.stop_name, 'TRANSFER', rail.INTERCHANGE_MINUTES),
        busRide,
        walkStep(at(busTo), destCoords, busTo.stop_name, 'Destination College')
      ],
      rides: [ride, busRide],
      targetArrivalMin
    });
    if (!best || candidate.durationMinutes < best.durationMinutes) best = candidate;
  }
  return best;
}

/**
 * 4. findTransitCandidates(originCoords, destCoords, arrivalTime, modes)
 * Uses indexed Mumbai GTFS data to generate factual multimodal candidate routes.
 */
function findTransitCandidates(originCoords, destCoords, arrivalTime = '09:00', allowedModes = ['train', 'metro', 'bus', 'auto', 'walk']) {
  const targetArrivalMin = timeToMinutes(arrivalTime);
  const originNearbyStops = findNearbyStops(originCoords.lat, originCoords.lon, 4500);
  const destNearbyStops = findNearbyStops(destCoords.lat, destCoords.lon, 4500);

  // The nearest stops, plus every station in reach: in busy areas bus stops alone
  // would fill the list and no train or metro would ever be considered
  const withStations = (stops) => [...stops.slice(0, 80), ...stops.slice(80).filter((s) => rail.getStation(s.stop_id))];
  const topOriginStops = withStations(originNearbyStops);
  const topDestStops = withStations(destNearbyStops);

  const directPairsByRoute = new Map();

  if (topOriginStops.length > 0 && topDestStops.length > 0) {
    const oPlaceholders = topOriginStops.map(() => '?').join(',');
    const dPlaceholders = topDestStops.map(() => '?').join(',');
    const oIds = topOriginStops.map(s => s.stop_id);
    const dIds = topDestStops.map(s => s.stop_id);

    const directStmt = db.prepare(`
      SELECT 
        t.trip_id,
        t.route_id,
        t.trip_headsign,
        r.route_short_name,
        r.route_long_name,
        r.route_type,
        r.route_color,
        r.agency_id,
        a.agency_name,
        st1.stop_id as orig_stop_id,
        st1.departure_time as dep_time,
        st1.stop_sequence as orig_seq,
        s1.stop_name as orig_stop_name,
        s1.stop_lat as orig_stop_lat,
        s1.stop_lon as orig_stop_lon,
        st2.stop_id as dest_stop_id,
        MAX(st2.arrival_time) as arr_time,
        st2.stop_sequence as dest_seq,
        s2.stop_name as dest_stop_name,
        s2.stop_lat as dest_stop_lat,
        s2.stop_lon as dest_stop_lon
      FROM gtfs_stop_times st1
      JOIN gtfs_stop_times st2 ON st1.trip_id = st2.trip_id AND st1.stop_sequence < st2.stop_sequence
      JOIN gtfs_trips t ON st1.trip_id = t.trip_id
      JOIN gtfs_routes r ON t.route_id = r.route_id
      JOIN gtfs_agency a ON r.agency_id = a.agency_id
      JOIN gtfs_stops s1 ON st1.stop_id = s1.stop_id
      JOIN gtfs_stops s2 ON st2.stop_id = s2.stop_id
      WHERE st1.stop_id IN (${oPlaceholders}) AND st2.stop_id IN (${dPlaceholders})
      -- One trip for every route and pair of stops; a row limit here would drop
      -- whole lines, such as a metro that stops running before the buses do
      GROUP BY t.route_id, st1.stop_id, st2.stop_id
      ORDER BY arr_time DESC
    `);

    const directTrips = directStmt.all(...oIds, ...dIds);
    for (const trip of directTrips) {
      const oStop = topOriginStops.find(s => s.stop_id === trip.orig_stop_id);
      const dStop = topDestStops.find(s => s.stop_id === trip.dest_stop_id);
      if (!oStop || !dStop) continue;
      // A fast train is only an option where fast trains really stop
      if (/_FAST$/.test(trip.route_id) && railRideMinutes(trip) === null) continue;

      const totalWalkMeters = (oStop.distanceMeters || 0) + (dStop.distanceMeters || 0);
      const routeKey = (trip.route_short_name || trip.route_id).toLowerCase().trim();
      trip.orig_stop_lat = oStop.stop_lat;
      trip.orig_stop_lon = oStop.stop_lon;
      trip.dest_stop_lat = dStop.stop_lat;
      trip.dest_stop_lon = dStop.stop_lon;

      // Keep the best stop pair for this route line (lowest walking distance)
      const existing = directPairsByRoute.get(routeKey);
      if (!existing || totalWalkMeters < existing.totalWalkMeters) {
        directPairsByRoute.set(routeKey, {
          trip,
          oStop,
          dStop,
          totalWalkMeters
        });
      }
    }
  }

  const byWalk = Array.from(directPairsByRoute.values()).sort((a, b) => a.totalWalkMeters - b.totalWalkMeters);
  // A ride that leaves a very long walk is only offered when every ride does
  const walkable = byWalk.filter((p) => p.totalWalkMeters <= MAX_DIRECT_WALK_METRES);
  const directPairs = (walkable.length ? walkable : byWalk).slice(0, 6);
  // A direct train or metro is worth offering even when six buses stop closer
  const extras = new Set();
  for (const routeType of [1, 2]) {
    if (directPairs.some((p) => p.trip.route_type === routeType)) continue;
    const best = walkable.find((p) => p.trip.route_type === routeType);
    if (best) {
      directPairs.push(best);
      extras.add(best);
    }
  }
  const candidates = [];

  // Build Route Candidates based on available direct routes
  directPairs.forEach((pair, idx) => {
    const { trip, oStop, dStop } = pair;
    const modeName = trip.route_type === 1 ? 'metro' : (trip.route_type === 2 ? 'train' : 'bus');
    if (!allowedModes.includes(modeName)) return;

    // Check leg distances
    const firstMileWalkKm = +(oStop.distanceMeters / 1000).toFixed(2);
    const lastMileWalkKm = +(dStop.distanceMeters / 1000).toFixed(2);
    const transitDistKm = +(haversineDistance(trip.orig_stop_lat, trip.orig_stop_lon, trip.dest_stop_lat, trip.dest_stop_lon)).toFixed(2);

    const firstMileWalkMin = Math.round(firstMileWalkKm * 13.5);
    const lastMileWalkMin = Math.round(lastMileWalkKm * 13.5);

    // Calculate transit duration in minutes
    const depMin = timeToMinutes(trip.dep_time);
    const arrMin = timeToMinutes(trip.arr_time);
    let transitDurationMin = arrMin - depMin;
    if (transitDurationMin <= 0) transitDurationMin = Math.round(transitDistKm * 2.2);

    // Retrieve all intermediate transit stops along this trip segment to form the track
    const minSeq = Math.min(trip.orig_seq, trip.dest_seq);
    const maxSeq = Math.max(trip.orig_seq, trip.dest_seq);
    const intermediateStops = db.prepare(`
      SELECT s.stop_id as id, s.stop_name as name, s.stop_lat as lat, s.stop_lon as lon
      FROM gtfs_stop_times st
      JOIN gtfs_stops s ON st.stop_id = s.stop_id
      WHERE st.trip_id = ? AND st.stop_sequence BETWEEN ? AND ?
      ORDER BY st.stop_sequence ASC
    `).all(trip.trip_id, minSeq, maxSeq)
      .map(({ id, name, lat, lon }) => ({ name, ...stationPosition(id, lat, lon) }));

    // Trains and metros take their time from the official figures, not the sample trips
    transitDurationMin = railRideMinutes(trip) ?? transitDurationMin;

    const published = transitDurationMin;
    if (modeName === 'bus') transitDurationMin = busRideMinutes(transitDurationMin, intermediateStops);

    const totalDurationMin = firstMileWalkMin + transitDurationMin + lastMileWalkMin + 5; // 5 min platform buffer
    // Fares follow the distance travelled, which is longer than the straight line
    const from = rail.getStation(trip.orig_stop_id);
    const to = rail.getStation(trip.dest_stop_id);
    const sameLine = modeName !== 'bus' && from && to && from.line === to.line && from.index !== to.index;
    const stopsKm = intermediateStops.slice(1).reduce((total, stop, i) => total + kmBetween(intermediateStops[i], stop), 0);
    const rideKm = +(sameLine ? rail.rideKm(from.line, from.index, to.index) : Math.max(stopsKm, transitDistKm)).toFixed(2);
    let priced;
    if (modeName === 'bus') {
      priced = busFare(trip.agency_id, rideKm, {
        routeName: trip.route_short_name,
        ends: [intermediateStops[0], intermediateStops[intermediateStops.length - 1]],
      });
    } else {
      const line = sameLine ? from.line : null;
      const stations = [intermediateStops[0]?.name, intermediateStops[intermediateStops.length - 1]?.name];
      priced = ticketRides([{ mode: modeName, line, km: rideKm, fromIndex: from?.index, toIndex: to?.index, stations }])[0];
    }
    const fare = priced.fare;

    const estDepMin = targetArrivalMin - totalDurationMin;
    const estArrMin = estDepMin + totalDurationMin;

    let displayRouteName = trip.route_short_name;
    if (modeName === 'bus' && !displayRouteName.toLowerCase().startsWith('bus')) {
      displayRouteName = `Bus ${displayRouteName}`;
    } else if (modeName === 'metro') {
      if (displayRouteName.toLowerCase().startsWith('line')) {
        displayRouteName = `Metro ${displayRouteName}`;
      } else if (!displayRouteName.toLowerCase().includes('metro')) {
        displayRouteName = `Metro Line ${displayRouteName}`;
      }
    } else if (modeName === 'train' && !displayRouteName.toLowerCase().startsWith('train')) {
      displayRouteName = `Train ${displayRouteName}`;
    }

    const routeLegs = [
      {
        type: 'WALK',
        description: `Walk from starting point to ${trip.orig_stop_name}`,
        from: 'Origin',
        to: trip.orig_stop_name,
        distanceKm: firstMileWalkKm,
        durationMinutes: firstMileWalkMin,
        mode: 'walk'
      },
      {
        type: 'TRANSIT',
        description: `Board ${displayRouteName} towards ${trip.trip_headsign}`,
        from: trip.orig_stop_name,
        to: trip.dest_stop_name,
        agency: trip.agency_name,
        routeId: trip.route_id,
        routeShortName: trip.route_short_name,
        mode: modeName,
        fareRupees: fare,
        ...(priced.note ? { fareApprox: priced.approximate, fareNote: priced.note } : {}),
        distanceKm: rideKm,
        durationMinutes: transitDurationMin,
        departureTime: trip.dep_time ? trip.dep_time.substring(0, 5) : '08:15',
        arrivalTime: trip.arr_time ? trip.arr_time.substring(0, 5) : '08:45'
      },
      {
        type: 'WALK',
        description: `Walk from ${trip.dest_stop_name} to college destination`,
        from: trip.dest_stop_name,
        to: 'Destination College',
        distanceKm: lastMileWalkKm,
        durationMinutes: lastMileWalkMin,
        mode: 'walk'
      }
    ];

    const tripStations = intermediateStops.length >= 2
      ? (trip.orig_seq <= trip.dest_seq ? intermediateStops : intermediateStops.reverse())
      : [
          { name: trip.orig_stop_name, lat: trip.orig_stop_lat, lon: trip.orig_stop_lon },
          { name: trip.dest_stop_name, lat: trip.dest_stop_lat, lon: trip.dest_stop_lon }
        ];

    candidates.push({
      id: `route-gtfs-${trip.route_id}-${idx + 1}`,
      title: `${displayRouteName} + Walking`,
      subtitle: `${trip.orig_stop_name} → ${trip.dest_stop_name}`,
      primaryMode: modeName,
      modesIncluded: [modeName, 'walk'],
      durationMinutes: totalDurationMin,
      walkingDurationMinutes: firstMileWalkMin + lastMileWalkMin,
      totalWalkingDistanceKm: +(firstMileWalkKm + lastMileWalkKm).toFixed(2),
      fareRupees: fare,
      transfers: 0,
      estimatedDeparture: minutesToTime(estDepMin),
      estimatedArrival: minutesToTime(estArrMin),
      legs: routeLegs,
      stopsCount: Math.abs(trip.dest_seq - trip.orig_seq) + 1,
      transitStations: tripStations,
      sourceLabel: transitDurationMin === published ? 'Verified GTFS Schedule' : 'GTFS route, estimated journey time',
      pathLegs: directPathLegs(originCoords, destCoords, modeName, trip, tripStations),
      isExtra: extras.has(pair)
    });
  });

  
  // Note: Direct suburban train & metro lines are now queried directly from gtfs_* tables in SQLite

  // Journeys with a change, built only from lines and buses that exist. A train
  // or metro with changes is often much quicker or cheaper than anything direct,
  // so those are always worked out; the bus connection only when little goes direct.
  const context = { originCoords, destCoords, allowedModes, targetArrivalMin, originNearbyStops, destNearbyStops };
  const fewDirect = candidates.filter((c) => !c.isExtra).length < 4;
  candidates.push(...findRailOptionCandidates(context));
  if (fewDirect) {
    const feeder = findRailThenBusCandidate(context);
    if (feeder) candidates.push(feeder);
  }

  // Include Road / Auto alternative ONLY IF allowedModes includes 'auto'
  const roadDistKm = +(haversineDistance(originCoords.lat, originCoords.lon, destCoords.lat, destCoords.lon) * 1.3).toFixed(2);
  if (allowedModes.includes('auto')) {
    const autoDurationMin = Math.max(10, Math.round(roadDistKm * 2.8 + 8));
    const autoFareRupees = meterFare(roadDistKm, sharedVehicle(originCoords));
    const autoDepMin = targetArrivalMin - autoDurationMin;

    candidates.push({
      id: 'route-shared-auto-cab',
      title: 'Metered Auto / Taxi (Road)',
      subtitle: 'Direct Road Arterial Connection',
      primaryMode: 'auto',
      modesIncluded: ['auto'],
      durationMinutes: autoDurationMin,
      walkingDurationMinutes: 0,
      totalWalkingDistanceKm: 0,
      fareRupees: autoFareRupees,
      transfers: 0,
      estimatedDeparture: minutesToTime(autoDepMin),
      estimatedArrival: minutesToTime(targetArrivalMin),
      legs: [
        {
          type: 'ROAD',
          description: `Direct auto/cab ride via main arterial link (${roadDistKm} km)`,
          from: 'Origin',
          to: 'Destination College',
          mode: 'auto',
          fareRupees: autoFareRupees,
          fareApprox: true,
          fareNote: 'Meter fare by day; 25% more from midnight to 5 am',
          distanceKm: roadDistKm,
          durationMinutes: autoDurationMin
        }
      ],
      stopsCount: 2,
      transitStations: [],
      sourceLabel: 'Estimated Road Routing',
      pathLegs: [{ mode: 'auto', from: originCoords, to: destCoords }]
    });
  }

  // Include Pure Walking alternative ONLY IF allowedModes includes 'walk' and distance is feasible
  if (allowedModes.includes('walk') && roadDistKm <= 4.0) {
    const walkDuration = Math.round(roadDistKm * 13.5);
    candidates.push({
      id: 'route-pure-walk',
      title: 'Pedestrian Walk',
      subtitle: 'Zero Cost Active Commute',
      primaryMode: 'walk',
      modesIncluded: ['walk'],
      durationMinutes: walkDuration,
      walkingDurationMinutes: walkDuration,
      totalWalkingDistanceKm: roadDistKm,
      fareRupees: 0,
      transfers: 0,
      estimatedDeparture: minutesToTime(targetArrivalMin - walkDuration),
      estimatedArrival: minutesToTime(targetArrivalMin),
      legs: [
        {
          type: 'WALK',
          description: `Direct pedestrian walk to college campus (${roadDistKm} km)`,
          from: 'Origin',
          to: 'Destination College',
          distanceKm: roadDistKm,
          durationMinutes: walkDuration,
          mode: 'walk'
        }
      ],
      stopsCount: 0,
      transitStations: [],
      sourceLabel: 'Estimated Footpath',
      pathLegs: [{ mode: 'walk', from: originCoords, to: destCoords }]
    });
  }

  // STRICT GUARANTEE: Filter out any candidate that uses a disallowed mode in primaryMode or transit legs
  const filteredCandidates = candidates.filter(cand => {
    if (!allowedModes.includes(cand.primaryMode)) return false;
    for (const leg of cand.legs) {
      if ((leg.type === 'TRANSIT' || leg.type === 'ROAD') && leg.mode) {
        if (!allowedModes.includes(leg.mode)) return false;
      }
    }
    return true;
  });

  return filteredCandidates;
}

module.exports = {
  findNearbyStops,
  findRoutesServingStops,
  findTrips,
  findTransitCandidates,
  withMeasuredWalks,
  departureFor
};
