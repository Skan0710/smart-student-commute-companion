import React, { useState, useMemo, useEffect } from 'react';
import { Search as SearchIcon, RefreshCw, Users, Route } from 'lucide-react';
import TravelTogether from '../components/TravelTogether';
import MatchedJourneys from '../components/MatchedJourneys';
import { LoadingState, ErrorState, EmptyState, SearchInput, FilterBar, Select, Tabs, TabPanel } from '../components/ui';
import { applyListControls, buildActiveFilters } from '../utils/listControls';

const TABS = [
  { id: 'groups', label: 'Open Ride Groups', icon: Users },
  { id: 'journeys', label: 'Matched Journeys', icon: Route },
];

/**
 * TravelTogetherPage - ride groups and shared journeys in one place
 *
 * - Open Ride Groups: the group list with client-side search, filter and sort,
 *   and one-click join
 * - Matched Journeys: the opt-in shared travel flow
 *
 * Filter and sort state is kept here, so it survives a switch between tabs.
 */
export default function TravelTogetherPage({
  groups = [],
  onJoinGroup,
  onOpenCreateGroup,
  isLoading = false,
  loadError = null,
  onRetryLoad,
  isRefreshing = false,
  onRefresh,
  subTab = 'groups',
  onSubTabChange,
  onNavigate,
  onNotify,
}) {
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState('all');
  const [sortBy, setSortBy] = useState('departure');

  // Rides that have left drop off the list, also while the page stays open
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const openGroups = useMemo(() => groups.filter((g) => !g.expires_at || g.expires_at > now), [groups, now]);

  const visibleGroups = useMemo(
    () =>
      applyListControls(openGroups, {
        query,
        queryFields: ['origin_area', 'destination_college', 'notes', 'creator_pseudonym'],
        filters: {},
        sortKey:
          sortBy === 'departure'
            ? (g) => g.departure_time || ''
            : sortBy === 'spots'
            ? (g) => (g.max_members ?? 0) - (g.current_members ?? 0)
            : (g) => g.origin_area || '',
        sortDir: 'asc',
      }).filter((g) => {
        const isFull = (g.current_members ?? 0) >= (g.max_members ?? 0);
        if (availability === 'open') return !isFull;
        if (availability === 'full') return isFull;
        return true;
      }),
    [openGroups, query, availability, sortBy]
  );

  const activeFilters = buildActiveFilters(
    { availability },
    { availability: 'Availability' },
    { availability: { open: 'Open spots', full: 'Full groups' } },
    (field) => (field === 'availability' ? setAvailability('all') : undefined)
  );

  const handleClearAll = () => {
    setQuery('');
    setAvailability('all');
  };

  const showNoMatches = !isLoading && !loadError && openGroups.length > 0 && visibleGroups.length === 0;

  return (
    <div className="space-y-5">
      <header className="pb-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
            Travel Together
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
            Join a ride group, or match with students travelling your way
          </p>
        </div>
        {subTab === 'groups' && onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isRefreshing}
            aria-busy={isRefreshing}
            className="flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 transition-all disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500/60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        )}
      </header>

      <Tabs tabs={TABS} activeTab={subTab} onChange={onSubTabChange} ariaLabel="Travel Together sections" idPrefix="travel" fit className="max-sm:w-full" />

      {subTab === 'journeys' && (
        <TabPanel idPrefix="travel" tabId="journeys">
          <MatchedJourneys onNavigate={onNavigate} onNotify={onNotify} />
        </TabPanel>
      )}

      {subTab === 'groups' && (
        <TabPanel idPrefix="travel" tabId="groups" className="space-y-5">
          {/* Search / filter / sort controls */}
          <FilterBar
            activeFilters={activeFilters}
            onClearAll={handleClearAll}
            resultCount={visibleGroups.length}
          >
            <SearchInput
              value={query}
              onChange={setQuery}
              label="Search ride groups"
              placeholder="Search origin, college, or notes..."
              className="flex-1 min-w-[240px]"
            />

            <div className="flex flex-wrap gap-2.5">
              <Select
                label="Availability"
                id="group-availability-filter"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                options={[
                  { value: 'all', label: 'All groups' },
                  { value: 'open', label: 'Open spots' },
                  { value: 'full', label: 'Full groups' },
                ]}
              />
              <Select
                label="Sort by"
                id="group-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                options={[
                  { value: 'departure', label: 'Departure time' },
                  { value: 'spots', label: 'Most open spots' },
                  { value: 'area', label: 'Origin area (A-Z)' },
                ]}
              />
            </div>
          </FilterBar>

          <section aria-label="Ride groups" aria-busy={isLoading || isRefreshing}>
            {isLoading ? (
              <LoadingState
                headingLevel={2}
                title="Loading ride groups..."
                description="Fetching open student ride pools for your college routes."
              />
            ) : loadError ? (
              <ErrorState
                headingLevel={2}
                title="Ride groups unavailable"
                message={loadError}
                onRetry={onRetryLoad}
                retryLabel="Reload Groups"
              />
            ) : showNoMatches ? (
              <EmptyState
                headingLevel={2}
                icon={<SearchIcon />}
                title="No groups match your filters"
                description="Try a different search term, or clear the active filters to see all ride groups."
                action={
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/60"
                  >
                    Clear Filters
                  </button>
                }
              />
            ) : (
              <TravelTogether
                groups={visibleGroups}
                onJoinGroup={onJoinGroup}
                onOpenCreateGroup={onOpenCreateGroup}
              />
            )}
          </section>
        </TabPanel>
      )}
    </div>
  );
}
