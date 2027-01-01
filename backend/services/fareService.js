/**
 * Single-journey adult fares in rupees: suburban second class, metro and city bus.
 * Fares change, so every table says where it came from and when it was read.
 */

/** The fare of the first band whose upper distance covers the ride. */
const fs = require('fs');
const path = require('path');

const banded = (bands, km, beyond) => (bands.find(([upTo]) => km <= upTo) || [0, beyond])[1];

/*
 * Second class suburban fares are built the way the railway builds them: the
 * national basic fare for the distance, ₹3 MUTP surcharge beyond 10 km, ₹5
 * CIDCO surcharge on a journey to, from or through a change at a Navi Mumbai
 * station, then rounded to a multiple of ₹5. The basic table and rounding rule
 * are the Indian Railways fare tables. The ₹5 CIDCO amount is worked out from
 * published station fares.
 */
const RAIL_BASIC = [[10, 4], [15, 5], [20, 6], [30, 8], [35, 9], [40, 10], [45, 11], [50, 12], [55, 13], [65, 14],
  [70, 15], [75, 17], [80, 18], [85, 22], [95, 23], [100, 24], [110, 25], [115, 26], [120, 27], [125, 29], [135, 30]];
const MUTP_SURCHARGE = 3;
const CIDCO_SURCHARGE = 5;
// The app measures along the track, which can run a little over the railway's whole kilometres
const TRACK_TOLERANCE_KM = 0.3;

const CIDCO_STATIONS = /vashi|sanpada|juinagar|nerul|seawoods|belapur|kharghar|mansarovar|khandeshwar|panvel|digha|airoli|rabale|ghansoli|khairne|turbhe|targhar|bamandongri|kharkopar|ranjanpada|nhava|dronagiri|\buran\b/i;
const isCidcoStation = (name) => CIDCO_STATIONS.test(name || '');

// A part of ₹5 of one rupee is dropped; anything more goes up to the next ₹5
const roundFare = (amount) => (amount % 5 === 1 ? amount - 1 : Math.ceil(amount / 5) * 5);

function suburbanFare(km, cidco = false) {
  const chargeable = Math.ceil(km - TRACK_TOLERANCE_KM);
  const surcharges = (chargeable > 10 ? MUTP_SURCHARGE : 0) + (cidco ? CIDCO_SURCHARGE : 0);
  return roundFare(banded(RAIL_BASIC, chargeable, 35) + surcharges);
}

/*
 * Lines 2A and 7 are one operator's ticket. This is MMMOCL's station-to-station
 * fare chart (webapi.mmmocl.co.in, dated February 2024): Gundavali (0) up Line 7
 * to Dahisar East (13), then along Line 2A to Andheri West (29). Each digit is
 * the fare in tens of rupees.
 */
const LINES_2A_7_CHART = [
  '112222222233333444444555556666',
  '111122222223333334444445555566',
  '211112222222233333444444555556',
  '211112222222223333344444455555',
  '221111122222222333333444445555',
  '222211111222222223333344444555',
  '222211111222222223333334444455',
  '222221111122222222333333444445',
  '222221111112222222233333444444',
  '222222211111122222222333334444',
  '322222221111122222222233333444',
  '332222222111111222222223333344',
  '332222222111111222222222333334',
  '333222222221111122222222333333',
  '333322222221111112222222233333',
  '433332222222211111222222223333',
  '433332222222221111122222222333',
  '443333322222222111112222222223',
  '444333332222222211111122222223',
  '444433333222222221111122222222',
  '444433333222222222111112222222',
  '544443333322222222111111222222',
  '544444333332222222221111122222',
  '554444433333222222222111112222',
  '555444444333332222222211111222',
  '555544444333333222222221111112',
  '655554444433333322222222111112',
  '655555444443333332222222211111',
  '665555544444333332222222211111',
  '666555554444433333322222222111',
];
const DAHISAR_EAST = 13;
// Line 7 in the app starts with the three Line 9 stations, which the chart predates
const chartPosition = (lineKey, index) => {
  if (lineKey === 'M2A' && index >= 0) return DAHISAR_EAST + index;
  if (lineKey === 'M7' && index >= 3) return DAHISAR_EAST + 3 - index;
  return null;
};
const chartFare = (fromLine, fromIndex, toLine, toIndex) => {
  const tens = LINES_2A_7_CHART[chartPosition(fromLine, fromIndex)]?.[chartPosition(toLine, toIndex)];
  return tens === undefined ? null : Number(tens) * 10;
};

/* MMMOCL's distance slabs (mmmocl.co.in/fare-table.php), for trips the chart does not list. */
const LINES_2A_7 = [[3, 10], [12, 20], [18, 30], [24, 40], [30, 50], [36, 60], [42, 70]];

/*
 * Line 3 station to station, from the fare calculator on mmrcl.com. Stations run
 * in order from Aarey JVLR (0) to Cuffe Parade (26); each digit is the fare in
 * tens of rupees.
 */
const LINE_3 = [
  '012233344555566666777777777',
  '101222344455556666667777777',
  '210122334445555666667777777',
  '221012233444555666666677777',
  '322101223344555556666667777',
  '322210122344455556666666777',
  '333221022234445555566666667',
  '443322201223344555555666666',
  '444332210122334445555566666',
  '544433221012334445555556666',
  '554444322101223444455555566',
  '555444432210122334445555555',
  '555554433321012233344445555',
  '655555443322101223334444555',
  '665555544432210122233444445',
  '666655554443221012223334444',
  '666655554443322101223333444',
  '666666555544332210122233334',
  '766666555544332221012223334',
  '766666655554433222101222233',
  '777666655555443332210112223',
  '777666665555444332221011222',
  '777766666555444333221101122',
  '777776666655544433322110112',
  '777777666655554443322211012',
  '777777666665554443332221101',
  '777777766665555444433222210',
];

/*
 * Line 1: station-to-station, all 66 pairs checked against the journey planner on
 * reliancemumbaimetro.com on 1 January 2027. Both the rows and columns run
 * Versova to Ghatkopar; the number is the fare in tens.
 */
const LINE_1 = [
  '012223333444',
  '101222333344',
  '210122223334',
  '221012222333',
  '222101222233',
  '322210112223',
  '332221011222',
  '332221101222',
  '333222110112',
  '433322221011',
  '443332221101',
  '444333222110',
];

/* Navi Mumbai Metro from 7 September 2024: PTI and Hindustan Times on CIDCO's revised slabs. */
const NAVI_MUMBAI = [[4, 10], [8, 20]];

/**
 * @param {string} lineKey - M1, M2A, M7, M3 or NM1
 * @param {number} km - distance along the track
 * @param {number} [fromIndex] - station positions on the line; Line 1 prices by station
 * @param {number} [toIndex]
 */
function metroFare(lineKey, km, fromIndex, toIndex) {
  if (lineKey === 'M1') {
    const tens = LINE_1[fromIndex]?.[toIndex];
    if (tens > 0) return tens * 10;
    return banded([[1.5, 10], [5, 20], [9, 30]], km, 40);
  }
  // Without the stations, Line 3 cannot be priced more closely than its longest trip
  if (lineKey === 'M3') return Number(LINE_3[fromIndex]?.[toIndex] ?? 7) * 10;
  if (lineKey === 'NM1') return banded(NAVI_MUMBAI, km, 30);
  // Kashigaon to Gundavali, the two ends of the joined Lines 7 and 9, is reported at ₹50,
  // one step above what the slabs give for the distance measured here
  if (lineKey === 'M7' && Math.min(fromIndex, toIndex) === 0 && Math.max(fromIndex, toIndex) === 16) return 50;
  return chartFare(lineKey, fromIndex, lineKey, toIndex) ?? banded(LINES_2A_7, km, 80);
}

/*
 * BEST from 9 May 2025, as reported by Indian Express, Hindustan Times and PTI.
 * Route numbers ending in "AS" are air-conditioned. A trip that goes beyond
 * Mumbai's municipal limits costs ₹2 more. The limits are the OpenStreetMap
 * outlines of the two Mumbai districts.
 */
const BEST_ORDINARY = [[5, 10], [10, 15], [15, 20], [20, 30], [25, 35], [30, 40], [35, 45], [40, 50], [45, 55], [50, 60]];
const BEST_AC = [[5, 12], [10, 20], [15, 30], [20, 35], [25, 40], [30, 45], [35, 50], [40, 55], [45, 60], [50, 65]];
const bestFare = (bands, km) =>
  banded(bands, km, bands[bands.length - 1][1] + Math.ceil((km - 50) / 5) * 5);
const BEST_OUTSIDE_EXTRA = 2;
const isAirConditioned = (routeName) => /AS$/i.test(routeName || '');

const MUMBAI = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/mumbai_boundary.json'), 'utf8')).rings;
const inRing = (ring, lat, lon) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [aLat, aLon] = ring[i];
    const [bLat, bLon] = ring[j];
    if (aLat > lat !== bLat > lat && lon < ((bLon - aLon) * (lat - aLat)) / (bLat - aLat) + aLon) inside = !inside;
  }
  return inside;
};
const outsideMumbai = ({ lat, lon }) => !MUMBAI.some((ring) => inRing(ring, Number(lat), Number(lon)));

/*
 * Thane, Kalyan-Dombivli and Vasai-Virar buses publish no current chart. These
 * follow the older fares reported in the press, so they are shown as estimates.
 */
const OTHER_BUSES = {
  TMT: [[2, 7], [4, 10], [6, 13], [10, 17], [14, 21], [20, 25], [30, 31], [Infinity, 36]],
  KDMT: [[2, 6], [6, 10], [8, 12], [12, 20], [Infinity, 25]],
  VVMT: [[4, 10], [6, 13], [8, 15], [10, 17], [14, 21], [20, 25], [Infinity, 30]],
};

/*
 * NMMT, read from its own booking service (nmmtbus.com) on 1 January 2027.
 * Fares go by stages of about 2 km. Ordinary buses charge ₹7 for the first and
 * ₹2 for each further one; AC buses follow the list below, one entry a stage.
 * NMMT's distances run longer than straight lines between stops, which is what
 * the app measures, so that is scaled up and the fare shown as an estimate.
 */
const NMMT_AC = [10, 12, 15, 18, 20, 21, 24, 26, 28, 30, 33, 38, 43, 47, 47, 52, 52, 57, 57, 62, 66, 66, 71, 71];
const NMMT_ROAD_FACTOR = 1.15;

function nmmtFare(km, ac) {
  const stage = Math.max(1, Math.ceil((km * NMMT_ROAD_FACTOR) / 2));
  if (!ac) return 5 + 2 * stage;
  // Past the longest ride sampled, carry on at the same rate
  return NMMT_AC[stage - 1] ?? NMMT_AC[NMMT_AC.length - 1] + Math.ceil((stage - NMMT_AC.length) / 2) * 5;
}

/**
 * @param {string} agencyId - the GTFS agency running the bus
 * @param {number} km
 * @param {{ routeName?: string, ends?: Array<{ lat: number, lon: number }> }} [trip]
 *   - the route number and the stops boarded and left at
 * @returns {{ fare: number, approximate: boolean, note: string }}
 */
function busFare(agencyId, km, { routeName, ends = [] } = {}) {
  if (agencyId === 'BEST') {
    const ac = isAirConditioned(routeName);
    const extra = ends.some(outsideMumbai) ? BEST_OUTSIDE_EXTRA : 0;
    return {
      fare: bestFare(ac ? BEST_AC : BEST_ORDINARY, km) + extra,
      approximate: false,
      note: [ac ? 'AC bus' : '', extra ? 'Includes ₹2 for going beyond Mumbai city limits' : ''].filter(Boolean).join('. '),
    };
  }
  if (agencyId === 'NMMT') {
    const ac = /AC$/i.test(routeName || '');
    return {
      fare: nmmtFare(km, ac),
      approximate: true,
      note: `${ac ? 'AC bus. ' : ''}NMMT's fare stages; the distance is estimated`,
    };
  }
  return {
    fare: banded(OTHER_BUSES[agencyId] || OTHER_BUSES.TMT, km, 36),
    approximate: true,
    note: 'Fare is an estimate; this operator publishes no current fare chart',
  };
}

/*
 * A suburban ticket covers every change between trains, and Lines 2A and 7 are
 * one operator's ticket, so their fare is for the whole distance.
 */
const isSuburban = (ride) => ride.mode === 'train';
const isOperatedAsOne = (ride) => ride.line === 'M2A' || ride.line === 'M7';
const sameTicket = (before, after) =>
  (isSuburban(before) && isSuburban(after)) ||
  (isOperatedAsOne(before) && isOperatedAsOne(after) && before.line !== after.line);

/**
 * What each ride in a journey adds to the cost, in order.
 * @param {Array<{ mode: string, line: string, km: number, fromIndex?: number, toIndex?: number,
 *   stations?: string[] }>} rides - stations are the names boarded and left at
 * @returns {Array<{ fare: number, onSameTicket: boolean }>}
 */
function ticketRides(rides) {
  let ticketKm = 0;
  let paid = 0;
  let cidco = false;
  let start = null; // the first ride on the current ticket
  return rides.map((ride, i) => {
    const onSameTicket = i > 0 && sameTicket(rides[i - 1], ride);
    if (!onSameTicket) [ticketKm, paid, cidco, start] = [0, 0, false, ride];
    ticketKm += ride.km;
    cidco = cidco || (ride.stations || []).some(isCidcoStation);
    const total = isSuburban(ride)
      ? suburbanFare(ticketKm, cidco)
      // A ticket over both lines is priced from where it started
      : (onSameTicket && chartFare(start.line, start.fromIndex, ride.line, ride.toIndex)) ||
        metroFare(ride.line, ticketKm, ride.fromIndex, ride.toIndex);
    const fare = total - paid;
    paid = total;
    return { fare, onSameTicket };
  });
}

/*
 * Metered autos and black-and-yellow taxis from 1 September 2026: the MMRTA
 * tariff cards on transport.maharashtra.gov.in.
 */
const METER = { rickshaw: { first: 27, perKm: 18.22 }, taxi: { first: 33, perKm: 21.9 } };

/**
 * The day-time meter fare, as the cards list it: the per-km rate on the distance
 * to the nearest 100 m, never below the minimum. Nights (midnight to 5 am) cost
 * a quarter more.
 */
function meterFare(km, vehicle = 'rickshaw') {
  const { first, perKm } = METER[vehicle] || METER.rickshaw;
  return Math.max(first, Math.round((Math.round(km * 10) / 10) * perKm));
}

module.exports = { suburbanFare, metroFare, busFare, meterFare, ticketRides };
