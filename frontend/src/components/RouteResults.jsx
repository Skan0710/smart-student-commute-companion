import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Car,
  ChevronDown,
  CloudRain,
  ExternalLink,
  Footprints,
  Info,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import { ErrorState, ProgressBar, ComparisonBars, RouteBadge, TradeoffPill } from './ui';
import { staggerRouteCards } from '../utils/motion';
import { formatClockTime } from '../utils/formatters';
import { buildOsmDirectionsUrl } from '../utils/mapLinks';
import TripCheck from './TripCheck';

const SORTS = [
  { id: 'best', label: 'Best', key: null },
  { id: 'duration', label: 'Fastest', key: 'durationMinutes' },
  { id: 'fare', label: 'Cheapest', key: 'fareRupees' },
  { id: 'walk', label: 'Least walking', key: 'walkingDurationMinutes' },
];

function cleanRouteDisplayTitle(title, mode) {
  if (!title) return '';
  if (mode === 'bus') return title.replace(/^Bus\s+/i, 'Route ');
  if (mode === 'train') return title.replace(/^Train\s+/i, '');
  return title;
}

/** Honest trade-off pills computed by comparing the route with its alternatives. */
function deriveTradeoffs(route, alternatives) {
  const pills = [];
  const rivals = alternatives.filter(Boolean);
  const isLowest = (key) =>
    Number.isFinite(route[key]) &&
    rivals.length > 0 &&
    rivals.every((alt) => !Number.isFinite(alt[key]) || route[key] <= alt[key]);

  if (isLowest('durationMinutes')) pills.push({ label: 'Fastest option', type: 'positive', category: 'fastest' });
  if (isLowest('fareRupees')) pills.push({ label: 'Lowest fare', type: 'positive', category: 'cheapest' });
  if (route.transfers === 0) {
    pills.push({ label: 'Direct (0 transfers)', type: 'positive', category: 'transfers' });
  } else if (Number.isFinite(route.transfers)) {
    pills.push({ label: `${route.transfers} transfer${route.transfers === 1 ? '' : 's'}`, type: 'neutral', category: 'transfers' });
  }
  return pills;
}

/** Whole-number display for a metric the API may not supply (never invents a value). */
const showMetric = (value) => (Number.isFinite(value) ? Math.round(value) : '—');

/**
 * Reliability arrives as a 0–100 score from the standard planner and as a
 * LOW / MEDIUM / HIGH label from the personalized engine; show whichever the
 * backend sent and "—" when it sent neither.
 */
function formatReliability(route) {
  const value = route?.scores?.reliability ?? route?.reliability;
  if (typeof value === 'number' && Number.isFinite(value)) return `${Math.round(value)}%`;
  if (typeof value === 'string' && value.trim()) {
    const label = value.trim().toLowerCase();
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return '—';
}

function RouteDetail({ route, isBest, aiReasoning, allRoutes, maxBudgetRupees, directionsUrl, onOpenFeedback }) {
  const tradeoffs = route.tradeoffs || deriveTradeoffs(route, allRoutes.filter((r) => r.id !== route.id));
  const warnings = isBest ? aiReasoning?.warnings || [] : [];
  const reports = route.disruptionAlerts || [];

  return (
    <div className="border-t border-slate-200/80 dark:border-slate-800 p-4 space-y-4 animate-fade-in">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Walking', `${showMetric(route.walkingDurationMinutes)} min`],
          ['Transfers', Number.isFinite(route.transfers) ? route.transfers : '—'],
          ['Reliability', formatReliability(route)],
        ].map(([term, value]) => (
          <div key={term} className="rounded-xl bg-slate-50 dark:bg-slate-900/70 py-2">
            <dt className="text-[11px] text-slate-600 dark:text-slate-400">{term}</dt>
            <dd className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {isBest && (
        <div className="rounded-xl bg-[#800020]/5 dark:bg-blue-500/15 border border-[#800020]/20 dark:border-blue-400/30 p-3">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#800020] dark:text-blue-300 mb-1">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Why this route
          </h4>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {aiReasoning?.reason || aiReasoning?.summary || 'Calculated as the optimal route for travel time, transfers, and fare economy.'}
          </p>
        </div>
      )}

      {Array.isArray(tradeoffs) && tradeoffs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tradeoffs.map((item, idx) => (
            <TradeoffPill
              key={idx}
              label={typeof item === 'string' ? item : item.label}
              type={typeof item === 'string' ? 'positive' : item.type || 'neutral'}
              category={typeof item === 'string' ? 'reliable' : item.category || 'reliable'}
            />
          ))}
        </div>
      )}

      {(warnings.length > 0 || reports.length > 0) && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3">
          <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Watch out
          </h4>
          <ul className="list-disc pl-5 space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
            {warnings.map((warning, idx) => <li key={`w${idx}`}>{warning}</li>)}
            {reports.map((report, idx) => <li key={`r${idx}`}>Student report: {report.message}</li>)}
          </ul>
        </div>
      )}

      {route.legs?.length > 0 && (
        <div>
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Step by step</h4>
          <ol className="list-none">
            {route.legs.map((leg, idx) => (
              <li key={idx} className="relative flex gap-3 pb-3 last:pb-0">
                {idx < route.legs.length - 1 && (
                  <span aria-hidden="true" className="absolute left-[11px] top-6 bottom-0 border-l-2 border-dashed border-slate-300 dark:border-slate-700" />
                )}
                <span className="shrink-0 w-6 h-6 rounded-full border-2 border-[#800020] dark:border-blue-500 text-[11px] font-bold text-slate-900 dark:text-white inline-flex items-center justify-center">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 break-words">{leg.description}</span>
                    <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-400">
                      {!Number.isFinite(leg.durationMinutes) ? '—' : leg.durationMinutes > 0 ? `${leg.durationMinutes} min` : 'under 1 min'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-2 text-[11px] text-slate-600 dark:text-slate-400">
                    {leg.agency && <span>{leg.agency}</span>}
                    {leg.fareRupees !== undefined && <span>{leg.fareApprox ? '≈' : ''}₹{leg.fareRupees}</span>}
                    {leg.fareNote && <span>{leg.fareNote}</span>}
                    {leg.departureTime && <span className="tabular-nums">Around {leg.departureTime}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {route.mapSegments?.some((s) => s.source === 'road-via-stops') && (
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          This bus route isn&rsquo;t mapped, so its line follows the roads between its stops and may differ from the real route.
        </p>
      )}
      {route.mapSegments?.some((s) => s.mode === 'walk' && s.approximate) && (
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          No footpath could be fetched for part of this walk, so its distance and time are estimates.
        </p>
      )}

      {Number.isFinite(maxBudgetRupees) && maxBudgetRupees > 0 && Number.isFinite(route.fareRupees) && (
        <ProgressBar
          label="Fare vs your budget"
          value={route.fareRupees}
          max={maxBudgetRupees}
          variant={route.fareRupees > maxBudgetRupees ? 'rose' : 'emerald'}
          displayValue={`₹${route.fareRupees} of ₹${maxBudgetRupees}`}
          hint={route.fareRupees <= maxBudgetRupees ? `₹${maxBudgetRupees - route.fareRupees} left` : 'Over your budget'}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {directionsUrl ? (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-6 items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300 underline-offset-2 hover:underline rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Road directions on OpenStreetMap
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab; uses the points of this trip)</span>
          </a>
        ) : <span />}
        <button
          type="button"
          onClick={() => onOpenFeedback(route.id)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
          Rate this route
        </button>
      </div>

      <TripCheck route={route} />
    </div>
  );
}

/** "22:45" as the rest of the app writes it: "10:45 PM". */
const clockText = (time) => formatClockTime(new Date(`2000-01-01T${time}`).getTime()) || time;

export default function RouteResults({
  planResult,
  selectedRouteId,
  setSelectedRouteId,
  onOpenFeedback,
  maxBudgetRupees,
  onPreviewRoute,
}) {
  const containerRef = useRef(null);
  const [sortId, setSortId] = useState('best');
  const [showDetail, setShowDetail] = useState(true);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    setShowDetail(true);
    if (containerRef.current) {
      staggerRouteCards(containerRef.current.querySelectorAll('.route-card-animate'));
    }
  }, [planResult]);

  if (!planResult) return null;

  const { recommendation, alternatives = [], weather, traffic, scheduleContext } = planResult;
  const recRoute = recommendation?.route;
  const aiReasoning = recommendation?.aiReasoning;

  if (!recRoute) {
    return (
      <ErrorState
        title="No route found for this trip"
        message={aiReasoning?.reason || planResult.noRouteReason || 'No transit options were found within your selected modes and budget.'}
        suggestions={[
          'Choose a later arrival time.',
          'Turn on more travel modes (for example Bus or Metro).',
          'Raise your max budget under Budget and walking.',
          'Allow more walking time.',
        ]}
      />
    );
  }

  const allRoutes = [recRoute, ...alternatives].filter(Boolean);
  const activeRoute = allRoutes.find((r) => r.id === selectedRouteId) || recRoute;
  const sortKey = SORTS.find((s) => s.id === sortId)?.key;
  const orderedRoutes = sortKey
    ? [...allRoutes].sort((a, b) => (a[sortKey] ?? Infinity) - (b[sortKey] ?? Infinity))
    : allRoutes;
  const longest = Math.max(1, ...allRoutes.map((r) => r.durationMinutes || 0));

  // Area-level origin/destination from the plan request; null when unusable
  const directionsUrl = buildOsmDirectionsUrl({
    origin: planResult.query?.origin,
    destination: planResult.query?.destination,
    profile: 'car',
  });

  const selectRoute = (id) => {
    if (id === activeRoute.id) {
      setShowDetail((open) => !open);
    } else {
      setSelectedRouteId(id);
      setShowDetail(true);
    }
  };

  return (
    <div ref={containerRef} className="space-y-3 font-sans">
      {/* Conditions right now */}
      {(weather || traffic) && (
        <ul className="flex flex-wrap gap-2 list-none text-xs" aria-label="Conditions now">
          {weather && (
            <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-700 dark:text-slate-300">
              <CloudRain className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>
                <strong>{(weather.condition || 'Clear').split('/')[0].trim()}</strong> · {weather.temperatureC}°C · {weather.rainProbability}% rain
              </span>
            </li>
          )}
          {traffic && (
            <li
              title={traffic.description}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-700 dark:text-slate-300"
            >
              <Car className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              <span>
                <strong className="capitalize">{traffic.level}</strong> road traffic
                {traffic.expectedDelayMinutes > 0 ? ` · +${traffic.expectedDelayMinutes} min` : ''}
              </span>
            </li>
          )}
        </ul>
      )}

      {scheduleContext?.hasScheduleContext && (
        <div className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-xl p-3 text-xs flex items-center gap-2 text-blue-900 dark:text-blue-300">
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {scheduleContext.eventStartTime ? (
              <>
                Timed for <strong>{scheduleContext.eventTitle || 'class'}</strong> at {clockText(scheduleContext.eventStartTime)}
              </>
            ) : (
              <>Timed to arrive by {clockText(scheduleContext.targetArrivalTime)}</>
            )}
            {scheduleContext.isExamDay ? ' (includes a 20 minute exam buffer)' : ''}
          </span>
        </div>
      )}

      {allRoutes.some((route) => route.legs?.some((leg) => leg.fareApprox)) && (
        <p className="text-xs text-slate-600 dark:text-slate-400">≈ means the fare is estimated.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
          {allRoutes.length} route option{allRoutes.length === 1 ? '' : 's'}
        </h3>
        {allRoutes.length > 1 && (
          <div role="group" aria-label="Sort routes" className="flex flex-wrap gap-1">
            {SORTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSortId(id)}
                aria-pressed={sortId === id}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  sortId === id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <ul className="space-y-2.5 list-none">
        {orderedRoutes.map((route) => {
          const isBest = route.id === recRoute.id;
          const isSelected = route.id === activeRoute.id;
          const isOpen = isSelected && showDetail;
          const title = cleanRouteDisplayTitle(route.title, route.primaryMode);

          return (
            <li
              key={route.id}
              onMouseEnter={() => onPreviewRoute?.(route.id)}
              onMouseLeave={() => onPreviewRoute?.(null)}
              className={`route-card-animate rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-shadow ${
                isSelected
                  ? 'border-[#800020] dark:border-blue-400 ring-2 ring-[#800020]/20 dark:ring-blue-400/40 shadow-md'
                  : 'border-[#d8d3c5] dark:border-slate-800 hover:shadow-md'
              }`}
            >
              <button
                type="button"
                onClick={() => selectRoute(route.id)}
                onFocus={() => onPreviewRoute?.(route.id)}
                onBlur={() => onPreviewRoute?.(null)}
                aria-pressed={isSelected}
                aria-expanded={isOpen}
                className="w-full text-left p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 space-y-1.5">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <RouteBadge mode={route.primaryMode} size="sm" />
                      {isBest && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#800020] dark:bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          <Sparkles className="w-3 h-3" aria-hidden="true" /> Best pick
                        </span>
                      )}
                      {!isBest && route.badgeLabel && (
                        <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {route.badgeLabel}
                        </span>
                      )}
                    </span>
                    <span className="block text-sm font-extrabold leading-snug text-slate-900 dark:text-white break-words">{title}</span>
                    {route.subtitle && (
                      <span className="block text-[11px] leading-snug text-slate-600 dark:text-slate-400 break-words">{route.subtitle}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-2xl font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
                      {showMetric(route.durationMinutes)}
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400"> min</span>
                    </span>
                    <span className="block mt-1 text-sm font-extrabold text-amber-800 dark:text-amber-300 tabular-nums">
                      {Number.isFinite(route.fareRupees) ? `${route.legs?.some((leg) => leg.fareApprox) ? '≈' : ''}₹${route.fareRupees}` : 'Fare —'}
                    </span>
                  </span>
                </span>

                {/* Travel time relative to the slowest option */}
                <span aria-hidden="true" className="mt-3 block h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-[#800020] dark:bg-blue-500 transition-[width] duration-500"
                    style={{ width: `${((route.durationMinutes || 0) / longest) * 100}%` }}
                  />
                </span>

                <span className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="tabular-nums">
                    Leave <strong className="text-slate-900 dark:text-white">{route.estimatedDeparture || '—'}</strong>
                    {' → '}arrive {route.estimatedArrival || '—'}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Footprints className="w-3 h-3" aria-hidden="true" />
                      <span className="sr-only">Walking </span>
                      {showMetric(route.walkingDurationMinutes)} min
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </span>
                </span>

                {route.liveTrafficNote && (
                  <span className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <Car className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                    <span className="break-words">{route.liveTrafficNote}</span>
                  </span>
                )}
                {route.disruptionAlerts?.length > 0 && !isOpen && (
                  <span className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                    <span className="break-words">Student report: {route.disruptionAlerts[0].message}</span>
                  </span>
                )}
              </button>

              {isOpen && (
                <RouteDetail
                  route={route}
                  isBest={isBest}
                  aiReasoning={aiReasoning}
                  allRoutes={allRoutes}
                  maxBudgetRupees={maxBudgetRupees}
                  directionsUrl={directionsUrl}
                  onOpenFeedback={onOpenFeedback}
                />
              )}
            </li>
          );
        })}
      </ul>

      {allRoutes.length > 1 && (
        <div className="bg-white dark:bg-slate-900 border border-[#d8d3c5] dark:border-slate-800 rounded-2xl">
          <button
            type="button"
            onClick={() => setShowCompare((open) => !open)}
            aria-expanded={showCompare}
            className="w-full flex items-center justify-between gap-2 p-4 text-sm font-bold text-slate-900 dark:text-white rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              Compare time and fare
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showCompare ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {showCompare && (
            <div className="px-4 pb-4 space-y-5 animate-fade-in">
              <ComparisonBars
                title="Travel time across your options"
                valueUnit="min"
                items={allRoutes.map((r) => ({
                  label: r.id === recRoute.id ? `Best pick — ${cleanRouteDisplayTitle(r.title, r.primaryMode)}` : cleanRouteDisplayTitle(r.title, r.primaryMode),
                  value: r.durationMinutes,
                  emphasis: r.id === recRoute.id,
                  variant: r.id === recRoute.id ? 'emerald' : 'slate',
                }))}
              />
              <ComparisonBars
                title="Fare across your options"
                valueUnit="₹"
                items={allRoutes.map((r) => ({
                  label: r.id === recRoute.id ? `Best pick — ${r.title}` : r.title,
                  value: r.fareRupees,
                  displayValue: `₹${r.fareRupees}`,
                  emphasis: r.id === recRoute.id,
                  variant: r.id === recRoute.id ? 'amber' : 'slate',
                }))}
                emptyMessage="No fares reported for these options."
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
