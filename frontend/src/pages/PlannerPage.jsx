import React, { useEffect, useRef, useState } from 'react';
import { 
  RefreshCw, 
  Plus, 
  Compass, 
  Bookmark, 
  TrainFront, 
  AlertTriangle,
  Map as MapIcon
} from 'lucide-react';
import PlannerForm from '../components/PlannerForm';
import DashboardOverview from '../components/DashboardOverview';
import RouteResults from '../components/RouteResults';
import TripMap from '../components/TripMap';
import MyCommutesPage from './MyCommutesPage';
import TransitSearchPage from './TransitSearchPage';
import LiveAlertsPage from './LiveAlertsPage';
import { request } from '../services/api';
import { withPin } from '../utils/pinnedPlace';
import { Tabs, TabPanel } from '../components/ui';

/**
 * PlannerPage - Plan Route Hub with nested subpages
 * The route form and results sit beside a map that stays on screen; the map
 * switches routes, previews the trip being typed and can fill in either end.
 *
 * Subpages:
 * - 'planner': Multimodal transit recommendations & map routing
 * - 'mycommutes': Saved commute setups
 * - 'transit': Station & GTFS lookup
 * - 'alerts': Real-time crowd-sourced live transit alerts
 */
export default function PlannerPage({
  formData,
  setFormData,
  onPlan,
  isPlanning,
  planResult,
  showMap = false,
  isPlanStale = false,
  selectedRouteId,
  setSelectedRouteId,
  onSaveCommute,
  isCommuteSaved,
  onOpenFeedback,
  reports = [],
  onConfirm,
  onContradict,
  onOpenCreateReport,
  isConnected,
  isLoadingInitial = false,
  loadError = null,
  onRetryLoad,
  isRefreshing = false,
  onRefresh,
  savedCommutesCount = 0,
  groupsCount = 0,
  recentSearches = [],
  onSelectRecent,
  onNavigate,
  showDashboardOverview = true,
  // Props for nested subpages
  savedCommutes = [],
  savedCommutesLoading = false,
  savedCommutesError = null,
  savedCommutesRefreshing = false,
  onRefreshSavedCommutes,
  onPlanCommute,
  onRemoveCommute,
  activeSignature,
  transitQuery = '',
  onTransitQueryChange,
  onTransitSearch,
  transitStatus,
  transitResult,
  transitError,
  onTransitRetry,
  onTransitRefresh,
  onClearRecentSearches,
  onUseAsOrigin,
  onUseAsDestination,
  isConnectionLost = false,
  onReconnect,
  initialSubTab = 'planner',
  // Controlled mode: the app owns the sub-tab so deep links and hand-offs
  // (e.g. a recent-search chip → Transit Search) can switch it.
  subTab: controlledSubTab,
  onSubTabChange
}) {
  const [localSubTab, setLocalSubTab] = useState(initialSubTab);
  const subTab = controlledSubTab ?? localSubTab;
  const setSubTab = (next) => {
    setLocalSubTab(next);
    onSubTabChange?.(next);
  };

  const [previewRouteId, setPreviewRouteId] = useState(null);
  const [pickMode, setPickMode] = useState(null);
  const [isMapWide, setIsMapWide] = useState(false);
  const resultsRef = useRef(null);
  const mapRef = useRef(null);
  const revealResultsRef = useRef(false);
  // Below the desktop width the page is one column, and the map goes inside the form
  const [isNarrow, setIsNarrow] = useState(() => Boolean(window.matchMedia?.('(max-width: 1023px)').matches));

  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 1023px)');
    if (!query) return undefined;
    const update = () => setIsNarrow(query.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  // After the student asks for a plan, bring the new results into view
  useEffect(() => {
    if (!revealResultsRef.current) return;
    revealResultsRef.current = false;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    resultsRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, [planResult]);

  useEffect(() => {
    if (!pickMode) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPickMode(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickMode]);

  const planAndReveal = () => {
    revealResultsRef.current = true;
    setPickMode(null);
    onPlan();
  };

  // Go through the form when it is on screen, so the map's button validates like "Plan My Commute"
  const updateRoutes = () => {
    const form = document.getElementById('planner-form');
    if (form) form.requestSubmit();
    else planAndReveal();
  };

  const togglePick = (field) => {
    const next = pickMode === field ? null : field;
    setPickMode(next);
    // On narrow screens bring the map to the middle of the screen for picking
    if (next && window.innerWidth < 1024) requestAnimationFrame(() => mapRef.current?.scrollIntoView({ block: 'center' }));
  };

  const handlePick = async (value, spot) => {
    const field = pickMode;
    // Picked with Enter: go back to the box, which reads out what was chosen
    const fromKeyboard = document.activeElement?.classList.contains('leaflet-container');
    setFormData((prev) => ({ ...prev, [field]: value }));
    setPickMode(null);
    if (fromKeyboard) requestAnimationFrame(() => document.getElementById(`planner-${field}`)?.focus());
    if (!spot) return;
    // The spot is already set; this only swaps in the street or building name
    try {
      const data = await request(`/places/reverse?lat=${spot.lat}&lon=${spot.lon}`);
      if (data?.label) {
        setFormData((prev) => (prev[field] === value ? { ...prev, [field]: withPin(data.label, spot.lat, spot.lon) } : prev));
      }
    } catch {
      // The nearby-area name stays
    }
  };

  const besideMap = showMap && !isMapWide;
  const mapInForm = showMap && isNarrow && subTab === 'planner';
  const mapPanel = showMap && (
    <aside
      ref={mapRef}
      aria-label="Trip map"
      className={`isolate w-full min-w-0 h-[260px] sm:h-[380px] rounded-3xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-900/5 bg-white dark:bg-slate-900 ${
        isMapWide ? 'lg:h-[72vh]' : 'lg:sticky lg:top-28 lg:h-[calc(100vh-8.5rem)] lg:min-h-[480px]'
      }`}
    >
      <TripMap
        planResult={planResult}
        selectedRouteId={selectedRouteId}
        onSelectRoute={setSelectedRouteId}
        previewRouteId={previewRouteId}
        reports={reports}
        draftOrigin={formData.origin}
        draftDestination={formData.destination}
        isStale={isPlanStale}
        isPlanning={isPlanning}
        onUpdate={updateRoutes}
        pickMode={subTab === 'planner' ? pickMode : null}
        onPick={handlePick}
        onCancelPick={() => setPickMode(null)}
        isWide={isMapWide}
        onToggleWide={() => setIsMapWide((wide) => !wide)}
      />
    </aside>
  );

  const subPages = [
    { id: 'planner', label: 'Route Planner', icon: Compass },
    { id: 'mycommutes', label: 'My Commutes', icon: Bookmark, count: savedCommutesCount > 0 ? savedCommutesCount : undefined },
    { id: 'transit', label: 'Transit Search', icon: TrainFront },
    { id: 'alerts', label: 'Live Alerts', icon: AlertTriangle, count: reports.length > 0 ? reports.length : undefined },
  ];

  return (
    <div className="space-y-5 font-sans">
      {/* Compact header: the planner and map should be on screen straight away */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Plan Your Route &amp; Transit
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            {onRefresh && subTab === 'planner' && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isLoadingInitial || isRefreshing}
                aria-busy={isRefreshing}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 transition-all disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            )}
            {onOpenCreateReport && (
              <button
                type="button"
                onClick={onOpenCreateReport}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Post a report</span>
              </button>
            )}
          </div>
        </div>

        <Tabs
          idPrefix="planner"
          ariaLabel="Plan Route sections"
          tabs={subPages}
          activeTab={subTab}
          onChange={setSubTab}
          size="sm"
          className="w-full sm:w-auto"
          fit
        />
      </header>

      <div className={besideMap ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start' : 'flex flex-col gap-6'}>
      <div className={`min-w-0 w-full ${showMap && isMapWide ? 'max-w-3xl mx-auto' : ''}`}>
      {/* Subpage 1: Main Route Planner Form & Results */}
      {subTab === 'planner' && (
        <TabPanel idPrefix="planner" tabId="planner" className="space-y-4">
          {/* The form leads: planning a route is why a student opens this screen. */}
          <PlannerForm
            formData={formData}
            setFormData={setFormData}
            onPlan={planAndReveal}
            isLoading={isPlanning}
            onSaveCommute={onSaveCommute}
            isCommuteSaved={isCommuteSaved}
            pickMode={pickMode}
            onTogglePick={showMap ? togglePick : undefined}
            mapSlot={mapInForm ? mapPanel : null}
          />

          {/* On phones the map is above the results, so offer a way straight back to it */}
          {showMap && planResult && (
            <button
              type="button"
              onClick={() => mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="lg:hidden w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <MapIcon className="w-4 h-4" aria-hidden="true" />
              See routes on the map
            </button>
          )}

          <section ref={resultsRef} aria-label="Route recommendations" aria-busy={isPlanning} className="scroll-mt-24">
            <RouteResults
              planResult={planResult}
              selectedRouteId={selectedRouteId}
              setSelectedRouteId={setSelectedRouteId}
              onOpenFeedback={onOpenFeedback}
              maxBudgetRupees={formData.maxBudgetRupees}
              onPreviewRoute={setPreviewRouteId}
            />
          </section>
        </TabPanel>
      )}

      {/* Subpage 2: My Commutes */}
      {subTab === 'mycommutes' && (
        <TabPanel idPrefix="planner" tabId="mycommutes">
        <MyCommutesPage
          commutes={savedCommutes}
          isLoading={savedCommutesLoading}
          loadError={savedCommutesError}
          onRetryLoad={onRefreshSavedCommutes}
          isRefreshing={savedCommutesRefreshing}
          onRefresh={onRefreshSavedCommutes}
          onPlanCommute={(commute) => {
            onPlanCommute?.(commute);
            setSubTab('planner');
          }}
          onRemoveCommute={onRemoveCommute}
          isPlanning={isPlanning}
          activeSignature={activeSignature}
          onNavigateToPlanner={() => setSubTab('planner')}
        />
        </TabPanel>
      )}

      {/* Subpage 3: Transit Search */}
      {subTab === 'transit' && (
        <TabPanel idPrefix="planner" tabId="transit">
        <TransitSearchPage
          query={transitQuery}
          onQueryChange={onTransitQueryChange}
          onSearch={onTransitSearch}
          status={transitStatus}
          result={transitResult}
          error={transitError}
          onRetry={onTransitRetry}
          onRefresh={onTransitRefresh}
          recentSearches={recentSearches}
          onSelectRecent={onSelectRecent}
          onClearRecent={onClearRecentSearches}
          onUseAsOrigin={(val) => {
            onUseAsOrigin?.(val);
            setSubTab('planner');
          }}
          onUseAsDestination={(val) => {
            onUseAsDestination?.(val);
            setSubTab('planner');
          }}
        />
        </TabPanel>
      )}

      {/* Subpage 4: Live Alerts */}
      {subTab === 'alerts' && (
        <TabPanel idPrefix="planner" tabId="alerts">
        <LiveAlertsPage
          reports={reports}
          onConfirm={onConfirm}
          onContradict={onContradict}
          onOpenCreateReport={onOpenCreateReport}
          isConnected={isConnected}
          isConnectionLost={isConnectionLost}
          onReconnect={onReconnect}
          isLoading={isLoadingInitial}
          loadError={loadError}
          onRetryLoad={onRetryLoad}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
        />
        </TabPanel>
      )}
      </div>

      {!mapInForm && mapPanel}
      </div>

      {/* Context (saved commutes, alerts, next class) follows the task instead of delaying it */}
      {subTab === 'planner' && showDashboardOverview && (
        <DashboardOverview
          savedCommutesCount={savedCommutesCount}
          groupsCount={groupsCount}
          reportsCount={reports.length}
          isConnected={isConnected}
          isLoading={isLoadingInitial}
          loadError={loadError}
          onRetryLoad={onRetryLoad}
          recentSearches={recentSearches}
          onSelectRecent={onSelectRecent}
          onNavigate={(dest) => {
            if (['mycommutes', 'transit', 'alerts'].includes(dest)) {
              setSubTab(dest);
            } else if (onNavigate) {
              onNavigate(dest);
            }
          }}
          onOpenCreateReport={onOpenCreateReport}
          suggestedDeparture={planResult?.recommendation?.route?.estimatedDeparture || null}
          arrivalTarget={formData.desiredArrivalTime || null}
        />
      )}
    </div>
  );
}
