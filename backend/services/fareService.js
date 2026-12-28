/**
 * Single-journey adult fares in rupees: suburban second class, metro and city bus.
 * Fares change, so every table says where it came from and when it was read.
 */

/** The fare of the first band whose upper distance covers the ride. */
const banded = (bands, km, beyond) => (bands.find(([upTo]) => km <= upTo) || [0, beyond])[1];

/*
 * Suburban second class. No official table found; these bands agree with the
 * station fare charts at amazingmaharashtra.com (read December 2026).
 */
const SUBURBAN = [[10, 5], [30, 10], [55, 15], [70, 20], [90, 25], [110, 30]];
const suburbanFare = (km) => banded(SUBURBAN, km, 35);

/* Lines 2A and 7: MMMOCL's own fare calculator, December 2026. */
const LINES_2A_7 = [[3, 10], [12, 20], [18, 30], [24, 40], [30, 50]];

/*
 * Line 3: mumbaimetrotimes.com, checked December 2026 against MMRC's calculator.
 * It lists fares from Cuffe Parade only; these distance bands fit that list.
 */
const LINE_3 = [[2, 10], [5, 20], [7.5, 30], [12, 40], [18, 50], [24.5, 60]];

/*
 * Line 1: station-to-station, mumbaimetrotimes.com, December 2026. Both the
 * rows and columns run Versova to Ghatkopar; the number is the fare in tens.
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

/* Navi Mumbai Metro: theprint.in on the fare cut, and yometro.com's distance chart. */
const NAVI_MUMBAI = [[2, 10], [4, 15], [6, 20], [8, 25]];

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
  if (lineKey === 'M3') return banded(LINE_3, km, 70);
  if (lineKey === 'NM1') return banded(NAVI_MUMBAI, km, 30);
  return banded(LINES_2A_7, km, 60);
}

/*
 * BEST from 9 May 2025, as reported by freepressjournal.in. Its route list does
 * not say which buses are air-conditioned, so the ordinary fare is charged and
 * the AC fare is mentioned.
 */
const BEST_ORDINARY = [[5, 10], [10, 15], [15, 20], [20, 30], [25, 35], [30, 40], [35, 45], [40, 50], [45, 55], [50, 60]];
const BEST_AC = [[5, 12], [10, 20], [15, 30], [20, 35], [25, 40], [30, 45], [35, 50], [40, 55], [45, 60], [50, 65]];
const bestFare = (bands, km) =>
  banded(bands, km, bands[bands.length - 1][1] + Math.ceil((km - 50) / 5) * 5);

/**
 * @param {string} agencyId - the GTFS agency running the bus
 * @returns {{ fare: number, approximate: boolean, note: string }}
 */
function busFare(agencyId, km) {
  if (agencyId === 'BEST') {
    return {
      fare: bestFare(BEST_ORDINARY, km),
      approximate: false,
      note: `Ordinary bus; an AC bus costs ₹${bestFare(BEST_AC, km)}`,
    };
  }
  // No current fare chart could be found for Thane, Kalyan-Dombivli or Vasai-Virar
  return {
    fare: banded([[5, 6], [12, 12]], km, 20),
    approximate: true,
    note: 'Fare is a rough estimate; this operator’s fare chart is not available',
  };
}

const isSuburban = (ride) => ride.mode === 'train';
const isOperatedAsOne = (ride) => ride.line === 'M2A' || ride.line === 'M7';

/** One ticket covers both rides: any two suburban trains, or Metro 2A with Metro 7. */
const sameTicket = (before, after) =>
  (isSuburban(before) && isSuburban(after)) ||
  (isOperatedAsOne(before) && isOperatedAsOne(after) && before.line !== after.line);

/**
 * Prices rail and metro rides taken one after another. A ticket that covers
 * several rides is priced on their combined distance, and each ride carries
 * only what it adds to that ticket.
 *
 * @param {Array<{ mode: string, line: string, km: number, fromIndex?: number, toIndex?: number }>} rides
 * @returns {Array<{ fare: number, onSameTicket: boolean }>}
 */
function ticketRides(rides) {
  let ticketKm = 0;
  let paid = 0;
  return rides.map((ride, i) => {
    const onSameTicket = i > 0 && sameTicket(rides[i - 1], ride);
    if (!onSameTicket) {
      ticketKm = 0;
      paid = 0;
    }
    ticketKm += ride.km;
    const total = isSuburban(ride)
      ? suburbanFare(ticketKm)
      : metroFare(ride.line, ticketKm, ride.fromIndex, ride.toIndex);
    const fare = total - paid;
    paid = total;
    return { fare, onSameTicket };
  });
}

module.exports = { suburbanFare, metroFare, busFare, ticketRides };
