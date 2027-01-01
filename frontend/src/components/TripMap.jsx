import React from 'react';
import { Maximize2, Minimize2, RefreshCw, X } from 'lucide-react';
import MapView from './MapView';

/**
 * TripMap - the planner's map with its controls laid on top: route switching,
 * picking a place, updating an outdated plan and widening the map.
 */
export default function TripMap({
  planResult,
  selectedRouteId,
  onSelectRoute,
  previewRouteId,
  reports,
  draftOrigin,
  draftDestination,
  isStale,
  isPlanning,
  onUpdate,
  pickMode,
  onPick,
  onCancelPick,
  isWide,
  onToggleWide,
}) {
  const routes = isStale
    ? []
    : [planResult?.recommendation?.route, ...(planResult?.alternatives || [])].filter(Boolean);
  const activeId = routes.some((r) => r.id === selectedRouteId) ? selectedRouteId : routes[0]?.id;

  return (
    <div className="relative h-full w-full">
      <MapView
        planResult={planResult}
        selectedRouteId={selectedRouteId}
        disruptionReports={reports}
        draftOrigin={draftOrigin}
        draftDestination={draftDestination}
        isStale={isStale}
        previewRouteId={previewRouteId}
        onSelectRoute={onSelectRoute}
        isPicking={Boolean(pickMode)}
        onPick={onPick}
      />

      {/* Top overlay: what the map is waiting for, or the route switcher */}
      <div className="absolute top-3 left-14 right-14 z-[1000] flex justify-center pointer-events-none">
        {pickMode ? (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-blue-700 text-white text-xs font-bold pl-4 pr-1.5 py-1.5 shadow-lg" role="status">
            Click the exact spot {pickMode === 'origin' ? 'you start from' : 'you’re going to'}
            <span className="hidden lg:inline">or press Enter for the map’s centre</span>
            <button
              type="button"
              onClick={onCancelPick}
              aria-label="Stop picking on the map"
              className="w-6 h-6 inline-flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : isStale ? (
          <button
            type="button"
            onClick={onUpdate}
            disabled={isPlanning}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#800020] dark:bg-blue-600 text-white text-xs font-bold px-4 py-2 shadow-lg disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPlanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isPlanning ? 'Updating…' : 'Trip changed: update routes'}
          </button>
        ) : routes.length > 1 ? (
          <div role="group" aria-label="Show route on map" className="pointer-events-auto flex max-w-full gap-1 overflow-x-auto no-scrollbar rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-white/10 p-1 shadow-lg">
            {routes.map((route) => (
              <button
                key={route.id}
                type="button"
                onClick={() => onSelectRoute(route.id)}
                aria-pressed={route.id === activeId}
                title={route.title}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold capitalize tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                  route.id === activeId
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {route.primaryMode} · {route.durationMinutes}m{Number.isFinite(route.fareRupees) ? ` · ₹${route.fareRupees}` : ''}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onToggleWide}
        aria-pressed={isWide}
        aria-label={isWide ? 'Shrink map' : 'Widen map'}
        title={isWide ? 'Shrink map' : 'Widen map'}
        className="hidden lg:inline-flex absolute top-3 right-3 z-[1000] w-10 h-10 items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {isWide ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
