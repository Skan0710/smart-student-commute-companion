import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { inRegion, placeLabel, splitPin, withPin } from '../utils/pinnedPlace';
import L from 'leaflet';
import PLACES from '../data/places.json';

// Custom SVG Icons
function createCustomIcon(color, label, iconSvg) {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="
        background: ${color};
        width: 32px;
        height: 32px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #ffffff;
        box-shadow: 0 4px 10px rgba(0,0,0,0.5);
      ">
        <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
          ${iconSvg}
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32]
  });
}

const originIcon = createCustomIcon('#10b981', 'Origin', '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><circle cx="12" cy="12" r="6"/></svg>');
const destIcon = createCustomIcon('#6366f1', 'College', '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>');

const MODE_COLORS = {
  train: '#0284c7',
  rail: '#0284c7',
  metro: '#d97706',
  bus: '#ea580c',
  auto: '#a16207',
  shared_auto: '#a16207',
  walk: '#047857',
};
const colorFor = (mode) => MODE_COLORS[mode] || '#047857';

// Walking is dotted; anything drawn as a straight line is long-dashed and faded
function segmentStyle(segment) {
  const style = { color: colorFor(segment.mode), weight: 4.5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' };
  if (segment.approximate) return { ...style, dashArray: '10, 10', opacity: 0.65 };
  if (segment.mode === 'walk') return { ...style, weight: 5, dashArray: '1, 9' };
  return style;
}

const toLatLngs = (coordinates) => coordinates.map(([lon, lat]) => [lat, lon]);

/** The route leg by leg, each on a white casing so it reads over any street. */
/** A clickable alternative line. The route cards do the same job by keyboard, so it is not a tab stop. */
function AlternativeRoute(props) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.getElement()?.setAttribute('tabindex', '-1');
  });
  return <Polyline ref={ref} {...props} />;
}

function RouteSegments({ segments }) {
  return segments.map((segment, i) => (
    <React.Fragment key={i}>
      <Polyline
        positions={toLatLngs(segment.coordinates)}
        pathOptions={{ color: '#ffffff', weight: 8.5, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }}
        interactive={false}
      />
      <Polyline positions={toLatLngs(segment.coordinates)} pathOptions={segmentStyle(segment)} interactive={false} />
    </React.Fragment>
  ));
}

// Stops you board or leave at get a 24px hit area around the dot, big enough to tap
const stopIcon = (color, isSmall, isKey) => {
  const [dot, ring] = isSmall ? [3, 2] : [11, 3];
  const visible = dot + ring * 2;
  const size = isKey ? Math.max(24, visible) : visible;
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center"><div style="width:${dot}px;height:${dot}px;border-radius:50%;background:#fff;border:${ring}px solid ${color};box-sizing:content-box"></div></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -visible / 2],
  });
};

// From this zoom level on there is room to show every stop at full size
const ALL_STOPS_ZOOM = 14;

const isNear = ([lat, lon], coordinate, metres) =>
  Math.hypot((coordinate[0] - lon) * 105200, (coordinate[1] - lat) * 111000) <= metres;

/** Each stop's line colour, and whether the rider gets on or off there. */
function describeStops(stops, segments, fallbackColor) {
  const rides = (segments || []).filter((s) => s.mode !== 'walk' && s.coordinates.length > 1);
  return stops.map((stop) => {
    const ride = rides.find((r) => r.coordinates.some((c) => isNear(stop.coord, c, 150)));
    const isKey =
      !rides.length ||
      rides.some((r) => isNear(stop.coord, r.coordinates[0], 250) || isNear(stop.coord, r.coordinates[r.coordinates.length - 1], 250));
    return { ...stop, color: ride ? colorFor(ride.mode) : fallbackColor, isKey };
  });
}

// Leaflet reads a marker's title and alt only when it is created, so each is keyed by its name.
/**
 * Stop dots. Those you only ride past stay small until the map is zoomed in, so the track shows.
 * Only the stops you board or leave at are keyboard stops; tabbing through dozens of
 * passing stations would bury the rest of the page.
 */
function StopMarkers({ stops }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  return stops.map((station, idx) => (
    <Marker
      key={`${idx}-${station.name}-${station.isKey}`}
      position={station.coord}
      icon={stopIcon(station.color, !station.isKey && zoom < ALL_STOPS_ZOOM, station.isKey)}
      keyboard={station.isKey}
      title={`Transit stop: ${station.name || 'stop'}`}
      alt={`Transit stop: ${station.name || 'stop'}`}
    >
      <Popup>
        <div className="text-xs">
          <div className="font-bold text-amber-800 dark:text-amber-400">Transit Stop</div>
          <div className="text-slate-700 dark:text-slate-200">{station.name}</div>
        </div>
      </Popup>
    </Marker>
  ));
}

const words = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Every name a place goes by, matched the same way the planner matches it
const ALIASES = PLACES.flatMap((place) => place.aliases.map((alias) => ({ name: words(alias), place })));

// The places shown as dots while picking
const PICK_PLACES = PLACES.filter((place) => place.pick);

/**
 * The known place a text names: exactly, or by a known name in it as whole words,
 * so "Andheri West" is not plain "Andheri" and "NMIMS Vile Parle" is NMIMS. A
 * college beats a neighbourhood, and otherwise the longest name wins.
 */
export function locateArea(area) {
  const name = words(area);
  if (!name) return null;
  const joined = name.replace(/ /g, '');
  const padded = ` ${name} `;
  let best = null;
  for (const alias of ALIASES) {
    if (alias.name.replace(/ /g, '') === joined) return alias.place;
    if (!padded.includes(` ${alias.name} `)) continue;
    const rank = (alias.place.campus ? 1000 : 0) + alias.name.length;
    if (!best || rank > best.rank) best = { rank, place: alias.place };
  }
  return best?.place || null;
}

const AREA_FILLER = new Set(['station', 'stn', 'railway', 'metro', 'terminus', 'east', 'west', 'e', 'w', 'mumbai', 'navi', 'thane', 'maharashtra', 'india', 'college', 'of', 'engineering', 'institute', 'campus', 'the']);

/**
 * The point for a trip end: its pinned spot, or a known place when the text names
 * nothing else. A society beside a known area gets no pin until it is planned.
 */
export function resolveTripPoint(value) {
  if (typeof value !== 'string') return resolvePoint(value);
  const { label, lat, lon } = splitPin(value);
  if (lat !== undefined) return [lat, lon];
  const place = locateArea(label);
  if (!place) return null;
  let rest = ` ${words(label)} `;
  for (const { name } of [...ALIASES].sort((a, b) => b.name.length - a.name.length)) rest = rest.replace(` ${name} `, ' ');
  return rest.split(' ').every((word) => !word || AREA_FILLER.has(word)) ? [place.lat, place.lon] : null;
}

/** The known place closest to a clicked point. */
export function nearestArea({ lat, lng }) {
  const shrink = Math.cos((lat * Math.PI) / 180);
  return PLACES.reduce((best, place) => {
    const distance = (place.lat - lat) ** 2 + ((place.lon - lng) * shrink) ** 2;
    return !best || distance < best.distance ? { place, distance } : best;
  }, null).place;
}

/**
 * Robust coordinate normalizer that converts any representation
 * (GeoJSON [lon, lat], Leaflet [lat, lon], objects {lat, lon}, or area names)
 * into a verified Leaflet [lat, lon] pair.
 */
export function resolvePoint(pt) {
  if (!pt) return null;
  if (typeof pt === 'string') {
    const loc = locateArea(pt);
    return loc ? [loc.lat, loc.lon] : null;
  }
  if (Array.isArray(pt)) {
    const [a, b] = pt;
    if (typeof a === 'number' && typeof b === 'number') {
      // Mumbai latitude is ~18.8 - 19.5, longitude is ~72.7 - 73.3
      if (a > 50 && b < 50) return [b, a]; // GeoJSON [lon, lat] -> [lat, lon]
      return [a, b];
    }
  }
  if (typeof pt === 'object') {
    const lat = pt.lat ?? pt.latitude;
    const lon = pt.lon ?? pt.lng ?? pt.longitude;
    if (typeof lat === 'number' && typeof lon === 'number') {
      return [lat, lon];
    }
    const name = pt.display_name || pt.name || pt.area;
    if (name) {
      const loc = locateArea(name);
      if (loc) return [loc.lat, loc.lon];
    }
  }
  return null;
}

/**
 * Builds guaranteed continuous route coordinates under ALL conditions:
 * - Direct OSRM geometry if present
 * - Seamless connections to origin and destination
 * - Station-to-station corridor interpolation if geometry is absent
 */
function getRoutePoints(route, originCoord, destCoord) {
  if (!route) return [];
  const points = [];

  // 1. Try geometry coordinates (verified physical roads and tracks from backend)
  if (route.geometry && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length > 0) {
    route.geometry.coordinates.forEach((c) => {
      const pt = resolvePoint(c);
      if (pt) points.push(pt);
    });
  }

  // 2. If geometry coordinates are present, return them directly without inserting artificial straight jumps
  if (points.length >= 2) {
    return points;
  }

  // 3. Fallback only if no geometry coordinates were computed
  const fallback = [];
  if (originCoord) fallback.push(originCoord);
  const stations = route.transitStations || route.stations || [];
  stations.forEach((s) => {
    const sPt = resolvePoint(s);
    if (sPt) fallback.push(sPt);
  });
  if (destCoord) fallback.push(destCoord);

  return fallback;
}

// Re-measure the map whenever its container changes size
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

// Helper component to auto fit map bounds to routes
function FitBoundsToRoutes({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.isValid()) {
      map.invalidateSize();
      map.fitBounds(bounds, { paddingTopLeft: [40, 80], paddingBottomRight: [40, 45], maxZoom: 15 });
    }
  }, [bounds, map]);
  return null;
}

// While picking, a click marks exactly that spot; the dots are shortcuts to known areas
function PickLayer({ onPick }) {
  const pickRef = useRef(null);
  const pickAt = (latlng) => {
    if (!inRegion(latlng.lat, latlng.lng)) return;
    onPick(withPin(`Pinned spot near ${nearestArea(latlng).label}`, latlng.lat, latlng.lng), {
      lat: latlng.lat,
      lon: latlng.lng
    });
  };
  pickRef.current = pickAt;
  const map = useMapEvents({
    click: ({ latlng }) => pickAt(latlng),
  });
  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = 'crosshair';
    // Without a mouse: the arrow keys move the map and Enter picks its centre
    const crosshair = document.createElement('span');
    crosshair.className = 'pick-crosshair';
    crosshair.setAttribute('aria-hidden', 'true');
    crosshair.textContent = '+';
    container.appendChild(crosshair);
    container.setAttribute('role', 'application');
    container.setAttribute('aria-label', 'Map. Move it with the arrow keys, then press Enter to pick the centre.');
    const onKeyDown = (event) => {
      if (event.key !== 'Enter' || event.repeat || event.target !== container) return;
      event.preventDefault();
      pickRef.current(map.getCenter());
    };
    container.addEventListener('keydown', onKeyDown);
    // A student who started picking from the keyboard lands on the map
    if (document.activeElement?.matches(':focus-visible')) container.focus();
    return () => {
      container.style.cursor = '';
      crosshair.remove();
      container.removeAttribute('role');
      container.removeAttribute('aria-label');
      container.removeEventListener('keydown', onKeyDown);
    };
  }, [map]);

  return PICK_PLACES.map((entry) => (
    <CircleMarker
      key={entry.label}
      center={[entry.lat, entry.lon]}
      radius={6}
      bubblingMouseEvents={false}
      pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#2563eb', fillOpacity: 0.95 }}
      eventHandlers={{ click: () => onPick(entry.label) }}
    >
      <Tooltip direction="top">{entry.label}</Tooltip>
    </CircleMarker>
  ));
}

export default function MapView({
  planResult,
  selectedRouteId,
  disruptionReports = [],
  // The trip being edited; shown as soon as it differs from the planned one
  draftOrigin,
  draftDestination,
  isStale = false,
  previewRouteId = null,
  onSelectRoute,
  isPicking = false,
  onPick
}) {
  // Default coordinates: Central Mumbai
  const defaultCenter = [19.0760, 72.8777];

  const showDraft = isStale || !planResult;

  const allRoutes = useMemo(() => {
    if (!planResult || isStale) return [];
    const list = [];
    if (planResult.recommendation?.route) {
      list.push(planResult.recommendation.route);
    }
    if (Array.isArray(planResult.alternatives)) {
      list.push(...planResult.alternatives.filter(Boolean));
    }
    return list;
  }, [planResult, isStale]);

  const selectedRoute = useMemo(() => {
    if (allRoutes.length === 0) return null;
    if (!selectedRouteId) return allRoutes[0];
    return (
      allRoutes.find((r) => String(r.id) === String(selectedRouteId) || String(r.journeyId) === String(selectedRouteId)) ||
      allRoutes[0]
    );
  }, [allRoutes, selectedRouteId]);

  const placeName = (value) => (typeof value === 'string' ? value : value?.display_name || '');
  const originText = (showDraft && draftOrigin !== undefined
    ? draftOrigin
    : placeName(planResult?.query?.origin || selectedRoute?.origin)) || '';
  const destText = (showDraft && draftDestination !== undefined
    ? draftDestination
    : placeName(planResult?.query?.destination || selectedRoute?.destination)) || '';

  // A planned trip has exact coordinates; a half-typed one only has an area name.
  // Keyed by coordinates so typing does not re-fit the map until the place changes.
  const planned = showDraft ? null : planResult?.query;
  const originKey = (resolveTripPoint(planned?.origin) || resolveTripPoint(originText))?.join(',') || '';
  const destKey = (resolveTripPoint(planned?.destination) || resolveTripPoint(destText))?.join(',') || '';
  const originName = placeLabel(originText);
  const destName = placeLabel(destText);
  const originCoord = useMemo(() => (originKey ? originKey.split(',').map(Number) : null), [originKey]);
  const destCoord = useMemo(() => (destKey ? destKey.split(',').map(Number) : null), [destKey]);

  // Guaranteed points for the selected route
  const selectedRoutePoints = useMemo(() => {
    if (!selectedRoute) return [];
    const pts = getRoutePoints(selectedRoute, originCoord, destCoord);
    if (pts.length < 2 && originCoord && destCoord) {
      return [originCoord, destCoord];
    }
    return pts;
  }, [selectedRoute, originCoord, destCoord]);

  const stationsToDisplay = useMemo(() => {
    const list = selectedRoute?.transitStations || selectedRoute?.stations || [];
    return list
      .map((s) => {
        const coord = resolvePoint(s);
        return coord ? { name: s.name || s.display_name || 'Station', coord } : null;
      })
      .filter(Boolean);
  }, [selectedRoute]);

  // Compute bounding box for map
  const bounds = useMemo(() => {
    const latLngs = [];
    if (originCoord) latLngs.push(originCoord);
    if (destCoord) latLngs.push(destCoord);
    if (selectedRoutePoints.length > 0) {
      selectedRoutePoints.forEach((pt) => latLngs.push(pt));
    }
    if (stationsToDisplay.length > 0) {
      stationsToDisplay.forEach((s) => latLngs.push(s.coord));
    }
    if (latLngs.length === 0) return null;
    return L.latLngBounds(latLngs);
  }, [originCoord, destCoord, selectedRoutePoints, stationsToDisplay]);

  const previewRoute = previewRouteId
    ? allRoutes.find((r) => r.id === previewRouteId && r.id !== selectedRoute?.id)
    : null;

  const segments = selectedRoute?.mapSegments || null;
  const routeColor = colorFor(selectedRoute?.primaryMode || selectedRoute?.mode);
  const hasWalk = segments?.some((s) => s.mode === 'walk' && !s.approximate);
  const hasApproximate = segments?.some((s) => s.approximate);

  return (
    <div className="relative w-full h-full overflow-hidden font-sans">
      {/* Map Legend Overlay */}
      <ul
        aria-label="Map legend"
        className="absolute bottom-3 left-3 z-[1000] hidden sm:flex items-center gap-3 list-none bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 rounded-full px-3 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 shadow-lg"
      >
        <li className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Start
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" aria-hidden="true" />
          College
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-3.5 h-1.5 rounded-full" style={{ backgroundColor: routeColor }} aria-hidden="true" />
          Route
        </li>
        {hasWalk && (
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-[3px] border-dotted border-emerald-700 dark:border-emerald-400" aria-hidden="true" />
            Walk
          </li>
        )}
        {hasApproximate && (
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-slate-500" aria-hidden="true" />
            Straight line, no path found
          </li>
        )}
      </ul>

      <MapContainer
        center={bounds ? bounds.getCenter() : defaultCenter}
        zoom={12}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        {/* OpenStreetMap Tile Layer - Clean natural map theme in all modes */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <ResizeWatcher />
        {bounds && <FitBoundsToRoutes bounds={bounds} />}

        {/* Origin Marker */}
        {originCoord && (
          <Marker
            key={`origin-${originName}`}
            position={originCoord}
            icon={originIcon}
            title={`Starting area: ${originName}`}
            alt={`Starting area: ${originName}`}
          >
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-emerald-700 dark:text-emerald-400">Starting Point</div>
                <div className="text-slate-700 dark:text-slate-200 mt-0.5">
                  {originName}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Destination Marker */}
        {destCoord && (
          <Marker
            key={`destination-${destName}`}
            position={destCoord}
            icon={destIcon}
            title={`Destination college: ${destName}`}
            alt={`Destination college: ${destName}`}
          >
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-blue-700 dark:text-blue-400">Destination College</div>
                <div className="text-slate-700 dark:text-slate-200 mt-0.5">
                  {destName}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Alternative Routes Polylines (Muted dashed lines) */}
        {allRoutes.map((route) => {
          if (route.id === selectedRoute?.id) return null;
          const altPoints = getRoutePoints(route, originCoord, destCoord);
          if (altPoints.length < 2) return null;
          return (
            <AlternativeRoute
              key={route.id}
              positions={altPoints}
              pathOptions={{
                color: '#64748b',
                weight: 5,
                opacity: 0.55,
                dashArray: '5, 8'
              }}
              eventHandlers={{ click: () => onSelectRoute?.(route.id) }}
            >
              <Tooltip sticky>{route.title} · click to select</Tooltip>
            </AlternativeRoute>
          );
        })}

        {/* Selected route, leg by leg when the planner says how each one is travelled */}
        {segments && <RouteSegments segments={segments} />}
        {!segments && selectedRoutePoints.length >= 2 && (
          <>
            <Polyline
              positions={selectedRoutePoints}
              pathOptions={{
                color: routeColor,
                weight: 8,
                opacity: 0.28
              }}
            />
            <Polyline
              positions={selectedRoutePoints}
              pathOptions={{
                color: routeColor,
                weight: 4.5,
                opacity: 0.95
              }}
            />
          </>
        )}

        {/* Route being hovered or focused in the list */}
        {previewRoute && (
          <Polyline
            positions={getRoutePoints(previewRoute, originCoord, destCoord)}
            pathOptions={{ color: '#7c3aed', weight: 6, opacity: 0.9 }}
            interactive={false}
          />
        )}

        {/* The new trip, before its routes are fetched */}
        {showDraft && originCoord && destCoord && (
          <Polyline positions={[originCoord, destCoord]} pathOptions={{ color: '#64748b', weight: 3, dashArray: '4, 10' }} interactive={false} />
        )}

        {isPicking && <PickLayer onPick={onPick} />}

        {/* Transit stops: small dots so they do not bury the route */}
        <StopMarkers stops={describeStops(stationsToDisplay, segments, routeColor)} />

        {/* Disruption Warning Area Circles */}
        {disruptionReports.map((report) => {
          const location = locateArea(report.area);
          if (!location) return null;

          return (
            <Circle
              key={report.id}
              center={[location.lat, location.lon]}
              radius={450}
              pathOptions={{
                color: report.impact === 'high' ? '#ef4444' : '#f59e0b',
                fillColor: report.impact === 'high' ? '#ef4444' : '#f59e0b',
                fillOpacity: 0.25,
                weight: 2
              }}
            >
              <Popup>
                <div className="text-xs max-w-[200px]">
                  <div className="font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1">
                    <span>⚠ Community Disruption</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{report.area}</div>
                  <p className="text-slate-600 dark:text-slate-300 mt-1 text-[11px] leading-snug">{report.message}</p>
                </div>
              </Popup>
            </Circle>
          );
        })}
      </MapContainer>
    </div>
  );
}
