/**
 * The different ways of making a trip by train and metro: every chain of up to
 * four lines that meet at real interchanges, reached on foot or by shared
 * rickshaw at either end. The quickest and the cheapest way along each chain
 * are worked out, and the ones worth a student's attention are returned.
 *
 * Ride times come from the track data. Shared rickshaw times and fares are
 * estimates: there is no published list of shared routes.
 */
const { haversineDistance } = require('./routingService');
const rail = require('./railNetworkService');
const { metroFare, ticketRides, meterFare } = require('./fareService');

const MAX_RIDES = 4;
const MAX_OPTIONS = 6;
// Further than this and a shared ride is offered instead of the walk
const WALK_KM = 1.2;
// Where a student has turned autos off, they are asked to walk this far at most
const WALK_ONLY_KM = 2.5;
const SHARED_KM = 4;
// Minutes added when ranking, never shown: the Harbour branch to Goregaon has far fewer
// trains a day than the Western line beside it, so the wait for one is longer
const WAIT_PENALTY = { HRG: 3 };
// Ranking only, never shown. Shared rickshaws queue outside railway stations far
// more than outside metro-only ones, and a change across the street is more
// bother than one over a station footbridge
const NO_STAND_PENALTY = 10;
const STREET_CHANGE_PENALTY_PER_KM = 40;
// Same station under two lines
const SAME_PLACE_KM = 0.25;
// Branches of one line share most of their length; changing between them gains nothing
const BRANCHES = [['TH', 'THV'], ['URN', 'URB']];

const km = (a, b) => haversineDistance(a.lat, a.lon, b.lat, b.lon);

/** Autos may not enter the island city; taxis do that work there. */
const sharedVehicle = (place) => (place.lat < 19.043 && place.lon < 72.9 ? 'taxi' : 'rickshaw');

/*
 * A seat in a shared rickshaw is the meter fare plus 33%, split three ways: the
 * transport office's formula for approved share routes. The app does not know
 * which stands are approved, and shared taxi seats are a rough guess.
 */
const seatFare = (roadKm, vehicle) =>
  vehicle === 'rickshaw'
    ? Math.round((meterFare(roadKm) * 1.33) / 3)
    : Math.max(10, Math.round((10 + Math.max(0, roadKm - 1.5) * 6) / 5) * 5);

function sharedRide(distanceKm, vehicle) {
  const roadKm = distanceKm * 1.3;
  return {
    kind: 'shared',
    km: roadKm,
    minutes: 4 + Math.round(roadKm * 3.5),
    fare: seatFare(roadKm, vehicle),
  };
}

const isStand = (station) =>
  rail.listStations().some((s) => s.mode === 'train' && km(s, station) <= rail.INTERCHANGE_KM);

/** How to get between a place and a station, or null if it is too far. */
function linkTo(place, station, allowShared) {
  const distance = km(place, station);
  if (distance <= (allowShared ? WALK_KM : WALK_ONLY_KM)) {
    return { kind: 'walk', km: distance, minutes: Math.round(distance * 13.5), fare: 0 };
  }
  if (!allowShared || distance > SHARED_KM) return null;
  return { ...sharedRide(distance, sharedVehicle(place)), penalty: isStand(station) ? 0 : NO_STAND_PENALTY };
}

/** The lines of the allowed modes, with what each needs for the search. */
function buildNetwork(modes) {
  const byLine = new Map();
  for (const station of rail.listStations()) {
    if (!modes.includes(station.mode)) continue;
    if (!byLine.has(station.line)) byLine.set(station.line, []);
    byLine.get(station.line)[station.index] = station;
  }

  const lines = new Map();
  for (const [key, stations] of byLine) {
    const line = rail.getLine(key);
    const along = [0];
    const clock = [0];
    for (let i = 1; i < stations.length; i += 1) {
      along.push(along[i - 1] + km(stations[i - 1], stations[i]));
      clock.push(clock[i - 1] + line.minutes[i - 1]);
    }
    lines.set(key, { key, name: line.name, mode: line.mode, stations, along, clock, changes: new Map() });
  }

  // Where each pair of lines meets
  for (const a of lines.values()) {
    for (const b of lines.values()) {
      if (a === b) continue;
      const meetings = [];
      a.stations.forEach((from, i) =>
        b.stations.forEach((to, j) => {
          if (km(from, to) <= rail.INTERCHANGE_KM) meetings.push([i, j]);
        })
      );
      if (meetings.length) a.changes.set(b.key, meetings);
    }
  }
  return lines;
}

/** Every chain of lines that starts within reach of the origin and ends within reach of the destination. */
function lineChains(lines, access, egress) {
  const chains = [];
  const extend = (chain) => {
    const last = chain[chain.length - 1];
    if (egress.get(last).some(Boolean)) chains.push([...chain]);
    if (chain.length === MAX_RIDES) return;
    for (const next of lines.get(last).changes.keys()) {
      const sibling = BRANCHES.some((pair) => pair.includes(next) && chain.some((key) => pair.includes(key)));
      if (!sibling && !chain.includes(next)) extend([...chain, next]);
    }
  };
  for (const key of lines.keys()) if (access.get(key).some(Boolean)) extend([key]);
  return chains;
}

/**
 * The best boarding, changing and alighting stations along one chain of lines,
 * where each rupee counts as `rupeeWeight` minutes.
 */
function bestAlong(chain, lines, access, egress, rupeeWeight) {
  const cost = (link) => link.minutes + rupeeWeight * link.fare + (link.penalty || 0);
  let boarding = access.get(chain[0]).map((link, i) => link && { score: cost(link), access: link, i, previous: null });

  let best = null;
  for (let k = 0; k < chain.length; k += 1) {
    const line = lines.get(chain[k]);
    const alighting = line.stations.map((_, j) => {
      let found = null;
      boarding.forEach((state, i) => {
        if (!state || i === j) return;
        const distance = Math.abs(line.along[j] - line.along[i]);
        // Trains share one ticket, so their price is only roughly known until the whole journey is
        const fare = line.mode === 'metro' ? metroFare(line.key, distance, i, j) : distance * 0.25;
        const score = state.score + Math.abs(line.clock[j] - line.clock[i]) + rupeeWeight * fare;
        if (!found || score < found.score) found = { score, board: state, i, j };
      });
      return found;
    });

    if (k === chain.length - 1) {
      alighting.forEach((state, j) => {
        const link = egress.get(line.key)[j];
        if (!state || !link) return;
        const score = state.score + cost(link);
        if (!best || score < best.score) best = { score, last: state, egress: link };
      });
    } else {
      const next = lines.get(chain[k + 1]);
      const onward = next.stations.map(() => null);
      for (const [j, m] of line.changes.get(next.key)) {
        const state = alighting[j];
        if (!state) continue;
        const across = km(line.stations[j], next.stations[m]);
        const score = state.score + rail.INTERCHANGE_MINUTES + STREET_CHANGE_PENALTY_PER_KM * across;
        if (!onward[m] || score < onward[m].score) onward[m] = { score, access: state.board.access, i: m, previous: state };
      }
      boarding = onward;
    }
  }
  if (!best) return null;

  const rides = [];
  for (let state = best.last, k = chain.length - 1; state; state = state.board.previous, k -= 1) {
    const line = lines.get(chain[k]);
    rides.unshift({ line, from: state.i, to: state.j, board: line.stations[state.i], alight: line.stations[state.j] });
  }
  return { rides, access: best.last.board.access, egress: best.egress };
}

const sameStation = (a, b) => km(a, b) <= SAME_PLACE_KM;

const stationsOf = ({ line, from, to }) => line.stations.slice(Math.min(from, to), Math.max(from, to) + 1);

/** Rejects journeys no one would make: doubling back, or changing where one train goes through. */
function isSensible({ rides }, lines) {
  for (let k = 1; k < rides.length; k += 1) {
    const [before, after] = [rides[k - 1], rides[k]];
    const direct = [...lines.values()].some(
      (line) =>
        line.stations.some((s) => sameStation(s, before.board)) && line.stations.some((s) => sameStation(s, after.alight))
    );
    if (direct) return false;

    const ridden = rides.slice(0, k).flatMap(stationsOf);
    const revisits = stationsOf(after).some(
      (station) => !sameStation(station, after.board) && ridden.some((seen) => sameStation(seen, station))
    );
    if (revisits) return false;
  }
  return true;
}

const placeName = (station) => station.name.replace(/\(.*?\)|\b(Metro|Station|Junction)\b/g, '').trim();

/** Totals the way the planner will present them. */
function describe(journey) {
  const { rides, access, egress } = journey;
  let minutes = access.minutes + egress.minutes + rail.INTERCHANGE_MINUTES * (rides.length - 1) + 5;
  for (const ride of rides) minutes += Math.abs(ride.line.clock[ride.to] - ride.line.clock[ride.from]);
  const tickets = ticketRides(
    rides.map((ride) => ({
      mode: ride.line.mode,
      line: ride.line.key,
      km: rail.rideKm(ride.line.key, ride.from, ride.to),
      fromIndex: ride.from,
      toIndex: ride.to,
      stations: [ride.line.stations[ride.from]?.name, ride.line.stations[ride.to]?.name],
    }))
  );
  const priced = rides.map((ride, i) => ({ ...ride, ...tickets[i] }));
  const fare = access.fare + egress.fare + tickets.reduce((total, t) => total + t.fare, 0);

  return {
    access,
    egress,
    rides: priced.map((r) => ({
      line: r.line.key,
      lineName: r.line.name,
      board: r.board,
      alight: r.alight,
      fare: r.fare,
      onSameTicket: r.onSameTicket,
    })),
    minutes,
    fare,
    changes: rides.length - 1 + (access.kind === 'shared' ? 1 : 0) + (egress.kind === 'shared' ? 1 : 0),
    riddenKm: rides.reduce((total, r) => total + km(r.board, r.alight), 0) + access.km + egress.km,
    railKm: rides.reduce((total, r) => total + km(r.board, r.alight), 0),
    sharedKm: [access, egress].reduce((total, link) => total + (link.kind === 'shared' ? link.km : 0), 0),
    signature: [access.kind, ...rides.map((r) => r.line.name), egress.kind].join('>'),
    // The same stops by another line are the same journey to a passenger
    places: [access.kind, ...rides.flatMap((r) => [placeName(r.board), placeName(r.alight)]), egress.kind].join('>'),
    untimetabled: rides.filter((r) => rail.UNTIMETABLED_LINES.includes(r.line.key)).length,
    penalty: (access.penalty || 0) + (egress.penalty || 0) + rides.reduce((total, r) => total + (WAIT_PENALTY[r.line.key] || 0), 0),
  };
}

/**
 * The quickest, the cheapest, then the best of the rest, one for each chain of lines.
 */
function choose(options, directKm, oneTrain) {
  const sensible = options.filter(
    (o) =>
      (directKm <= 3 || o.riddenKm / directKm <= 2.8) &&
      // The train or metro has to do most of the travelling, not the rickshaws
      o.sharedKm <= o.railKm &&
      // Where one train does the whole trip, a change has to earn its place
      (!oneTrain || o.rides.length === 1 || o.minutes <= oneTrain.minutes - 5 || o.fare < oneTrain.fare)
  );
  if (!sensible.length) return [];
  const quickest = Math.min(...sensible.map((o) => o.minutes));
  const worthIt = sensible.filter(
    (o) =>
      o.minutes <= quickest * 1.35 + 10 &&
      // Something else is clearly quicker and no dearer or more bother
      !sensible.some(
        (other) =>
          other.changes <= o.changes &&
          ((other.minutes <= o.minutes - 8 && other.fare <= o.fare) ||
            (other.minutes <= o.minutes + 2 && other.fare <= o.fare - 35) ||
            // or simply better: no slower, and cheaper
            (other.minutes <= o.minutes && other.fare < o.fare && other.penalty <= o.penalty && other.access.kind === 'walk' && o.access.kind === 'shared'))
      )
  );

  const score = (o) => o.minutes + 0.5 * o.fare + 4 * o.changes + o.penalty;
  const chosen = [];
  const add = (option) => {
    if (chosen.length >= MAX_OPTIONS || !option) return;
    if (!chosen.some((c) => c.signature === option.signature || c.places === option.places)) chosen.push(option);
  };
  const ranked = (by) => [...worthIt].sort((a, b) => by(a) - by(b) || score(a) - score(b) || a.untimetabled - b.untimetabled);
  add(ranked((o) => o.minutes + o.penalty)[0]);
  add(ranked((o) => o.fare)[0]);
  ranked(score).forEach(add);
  return chosen;
}

/**
 * @param {{lat:number, lon:number}} origin
 * @param {{lat:number, lon:number}} destination
 * @param {{ modes: string[], allowShared?: boolean }} options - modes among 'train' and 'metro'
 * @returns {Array<{ rides, access, egress, minutes, fare, changes }>}
 */
function findJourneyOptions(origin, destination, { modes, allowShared = true }) {
  const lines = buildNetwork(modes);
  const access = new Map();
  const egress = new Map();
  for (const line of lines.values()) {
    access.set(line.key, line.stations.map((s) => linkTo(origin, s, allowShared)));
    egress.set(line.key, line.stations.map((s) => linkTo(destination, s, allowShared)));
  }

  const found = new Map();
  let oneTrain = null;
  for (const chain of lineChains(lines, access, egress)) {
    // Once for time, once for money
    for (const rupeeWeight of [0.1, 2]) {
      const journey = bestAlong(chain, lines, access, egress, rupeeWeight);
      if (!journey || !isSensible(journey, lines)) continue;
      const [first] = journey.rides;
      // A single walk-to-walk ride on a timetabled line is already offered from the timetable
      const plain = journey.rides.length === 1 && journey.access.kind === 'walk' && journey.egress.kind === 'walk';
      const option = describe(journey);
      if (plain && (!oneTrain || option.minutes < oneTrain.minutes)) oneTrain = option;
      // (not so for stations added past the end of the timetable's route)
      const inTimetable = !rail.UNTIMETABLED_LINES.includes(first.line.key) && !first.board.listed && !first.alight.listed;
      if (plain && inTimetable) continue;
      const id = `${option.signature}|${option.rides.map((r) => `${r.board.id}-${r.alight.id}`).join('|')}`;
      found.set(id, option);
    }
  }
  return choose([...found.values()], km(origin, destination), oneTrain);
}

module.exports = { findJourneyOptions, sharedVehicle };
