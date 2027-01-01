import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import MainLayout from './layouts/MainLayout';
import ErrorBoundary from './components/ErrorBoundary';
import { isArrivalOutdated, nextArrivalTime } from './utils/arrivalTime';
import { tripFromProfile } from './utils/profileTrip';
import { placeLabel } from './utils/pinnedPlace';
import Toast from './components/Toast';
import NotFound from './components/NotFound';
import { NAV_ITEMS, SECONDARY_SCREENS } from './components/Navbar';
import CreateReportModal from './components/CreateReportModal';
import CreateGroupModal from './components/CreateGroupModal';
import FeedbackModal from './components/FeedbackModal';
import ThankYouHost from './components/ThankYouHost';
import { announceThankYou } from './utils/thankYou';
import PreferencesDialog from './components/PreferencesDialog';
import PwaStatusBanner from './components/PwaStatusBanner';
import InstallPromoBanner from './components/InstallPromoBanner';
import FestiveCelebration from './components/FestiveCelebration';
import { 
  MainDashboardPage,
  AcademicsPage,
  StudyPlannerPage,
  PlannerPage, 
  MyCommutesPage, 
  TravelTogetherPage, 
  LiveAlertsPage, 
  TransitSearchPage, 
  NotificationsPage, 
  DeviceAlertsPage, 
  InstallShareHubPage, 
  AnalyticsPage, 
  OfflineQueuePage, 
  AccountPage 
} from './pages';
import { 
  requestPlan, 
  sendFeedback
} from './services/planner';
import { 
  listReports, 
  createReport, 
  voteStillHappening, 
  voteCleared 
} from './services/liveReports';
import { 
  listGroups, 
  createGroup, 
  joinGroup 
} from './services/rideGroups';
import { searchTransit } from './services/transit';
import { trackPageView, CONSENT_CHANGE_EVENT } from './services/analytics.js';
import { supabase, isSupabaseConfigured } from './config/supabase';
import {
  readRecentSearches,
  rememberSearch,
  clearRecentSearches,
  readAppPreferences,
  writeAppPreferences,
  resetAppPreferences,
  readSavedCommutes,
  saveCommute,
  removeSavedCommute,
  commuteSignature,
  isCommuteSaved,
  readNotificationReadIds,
  writeNotificationReadIds,
  isQuietHoursActive,
  readThemePreference,
  writeThemePreference,
  applyTheme,
} from './utils/uiPreferences';
import {
  readQueueState,
  enqueueReport,
  removeQueuedReport,
  retryQueuedReport,
  syncQueue,
} from './services/offlineQueue';
import {
  getPermission as getDeviceAlertPermission,
  requestPermission as requestDeviceAlertPermission,
  watchPermission as watchDeviceAlertPermission,
  showNotification as showDeviceNotification,
} from './services/deviceAlerts';
import { getSocket } from './services/socket';
import {
  signIn,
  signInWithGoogle,
  signInWithSupabaseToken,
  registerAccount,
  fetchCurrentUser,
  signOut,
  resetPassword,
} from './services/auth';
import PasswordModal from './components/PasswordModal';
import { AUTH_SESSION_EXPIRED_EVENT, AUTH_SESSION_KEY, readAuthSession } from './utils/authSession';
import {
  clearShareTargetData,
  getShareTargetData,
  watchShareTargetDeliveries,
} from './services/shareTarget';
import {
  readAnalyticsSnapshot,
  recordInstallOutcome,
  markInstalled,
  beginAnalyticsSession,
  beginOfflinePeriod,
  endOfflinePeriod,
  resetAnalytics,
  watchAnalytics,
} from './services/pwaAnalytics';
import useAsyncResource from './hooks/useAsyncResource';
import usePwaInstall, { isAppleTouchDevice } from './hooks/usePwaInstall';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

/**
 * Resolve a screen id (from `/?tab=`, nav clicks or in-app hand-offs) to the
 * tab that renders it plus, for Plan Route, the sub-tab to open. Returns null
 * for unknown ids so callers fall back to the default screen.
 */
function resolveScreen(requestedId) {
  // The Community screen is now the Matched Journeys tab of Travel Together
  const screenId = requestedId === 'community' ? 'journeys' : requestedId;
  if (!screenId) return null;
  if (NAV_ITEMS.some((item) => item.id === screenId)) {
    return { tab: screenId, subTab: 'planner' };
  }
  const secondary = SECONDARY_SCREENS.find((item) => item.id === screenId);
  if (secondary) {
    return { tab: secondary.route.tab, subTab: secondary.route.subTab || 'planner' };
  }
  return null;
}

/** Everything a plan depends on, so an edited form can be told apart from the planned one. */
const tripKey = (setup) =>
  `${commuteSignature(setup)}|${setup.walkingToleranceMinutes}|${setup.maxBudgetRupees}`;

export default function App() {
  // Desktop smooth scrolling via Lenis + GSAP ticker (no-ops on mobile/touch & reduced motion)
  useSmoothScroll();

  // Premium Light / Dark Theme state (persisted, system-aware fallback, premium light default)
  const [theme, setTheme] = useState(() => readThemePreference());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Synchronize theme across ThemeToggle, AccountProfileCard, and system changes
  useEffect(() => {
    const handleThemeEvent = (e) => {
      const newTheme = e.detail?.theme || readThemePreference();
      setTheme(newTheme);
      applyTheme(newTheme);
    };
    window.addEventListener('app-theme-change', handleThemeEvent);
    return () => window.removeEventListener('app-theme-change', handleThemeEvent);
  }, []);

  const handleToggleTheme = () => {
    const isCurrentlyDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    writeThemePreference(nextTheme);
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };

  // Deep links (PWA app shortcuts & shared links) open a specific screen once
  // on load via /?tab=<screenId>; unknown or missing values fall back to the
  // planner. Navigation afterwards is the existing in-app tab switching.
  const [initialScreen] = useState(() => {
    if (typeof window === 'undefined') return { tab: 'dashboard', subTab: 'planner' };
    try {
      const hasAuthHash = window.location.hash && (
        window.location.hash.includes('access_token') ||
        window.location.hash.includes('refresh_token') ||
        window.location.hash.includes('type=magiclink') ||
        window.location.hash.includes('type=recovery') ||
        window.location.hash.includes('type=signup') ||
        window.location.hash.includes('error=')
      );
      const params = new URLSearchParams(window.location.search);
      if (hasAuthHash || params.get('code') || params.get('tab') === 'account') {
        return { tab: 'account', subTab: 'planner' };
      }
      // Nav links used to point at #community, which can sit on top of any ?tab=
      const resolved = resolveScreen(window.location.hash === '#community' ? 'community' : params.get('tab'));
      if (resolved) return resolved;
      if (params.get('share-target')) return { tab: 'installshare', subTab: 'planner' };
    } catch {
      // Malformed query string — default view is the safe fallback.
    }
    return { tab: 'dashboard', subTab: 'planner' };
  });
  const [activeTab, setActiveTab] = useState(initialScreen.tab);
  // Plan Route hosts My Commutes / Transit Search / Live Alerts as sub-tabs
  const [plannerSubTab, setPlannerSubTab] = useState(initialScreen.tab === 'planner' ? initialScreen.subTab : 'planner');
  // Academics remembers its sub-tab; /?tab=goals opens the Schedule, where the goals are
  const [academicsSubTab, setAcademicsSubTab] = useState(initialScreen.subTab === 'calendar' ? 'calendar' : 'courses');
  const [travelSubTab, setTravelSubTab] = useState(initialScreen.subTab === 'journeys' ? 'journeys' : 'groups');

  // Move to any screen id: a core tab, or a secondary screen that may live
  // inside Plan Route (feed → Live Alerts, transit → Transit Search, …).
  const navigateToScreen = (screenId) => {
    const resolved = resolveScreen(screenId);
    if (!resolved) return;
    if (resolved.tab === 'planner') setPlannerSubTab(resolved.subTab);
    if (resolved.subTab === 'calendar') setAcademicsSubTab('calendar');
    if (resolved.tab === 'together') setTravelSubTab(resolved.subTab === 'journeys' ? 'journeys' : 'groups');
    setActiveTab(resolved.tab);
  };
  // A button that leaves with its screen (e.g. "Sign in" on a sample-data
  // banner) drops focus to the page; pick it up at the new content (WCAG 2.4.3)
  const screenShownRef = useRef(false);
  useEffect(() => {
    if (!screenShownRef.current) {
      screenShownRef.current = true;
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        document.getElementById('main-content')?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, plannerSubTab]);

  const historyStartedRef = useRef(false);
  // Each screen gets its own document title (WCAG 2.4.2); the home screen keeps
  // the one from index.html
  const defaultTitleRef = useRef(typeof document !== 'undefined' ? document.title : '');
  useEffect(() => {
    const subScreens = { mycommutes: 'mycommutes', transit: 'transit', alerts: 'livealerts' };
    let screenId = activeTab === 'planner' ? subScreens[plannerSubTab] || 'planner' : activeTab;
    if (activeTab === 'together' && travelSubTab === 'journeys') screenId = 'journeys';
    const screen = [...NAV_ITEMS, ...SECONDARY_SCREENS].find((item) => item.id === screenId);
    document.title =
      screen && screenId !== 'dashboard' ? `${screen.label} | Smart Student Companion` : defaultTitleRef.current;

    // Keep the address in step with the screen, so a refresh stays where the student is
    const url = new URL(window.location.href);
    if (screenId === 'dashboard') url.searchParams.delete('tab');
    else url.searchParams.set('tab', screenId);
    if (url.hash === '#community') url.hash = '';
    if (url.href !== window.location.href) {
      // A new screen is a new step; tidying the address of the first one is not
      const moved = historyStartedRef.current && url.searchParams.get('tab') !== new URLSearchParams(window.location.search).get('tab');
      window.history[moved ? 'pushState' : 'replaceState'](window.history.state, '', url.pathname + url.search + url.hash);
    }
    historyStartedRef.current = true;
  }, [activeTab, plannerSubTab, travelSubTab]);

  // A new screen starts at its top, not wherever the last one was scrolled to
  const firstScreenRef = useRef(true);
  useLayoutEffect(() => {
    if (firstScreenRef.current) {
      firstScreenRef.current = false;
      return;
    }
    if (window.__lenis) window.__lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, plannerSubTab, travelSubTab]);

  // Back and forward (Android's button, the iPhone swipe) show that screen again
  useEffect(() => {
    const showScreen = () => navigateToScreen(new URLSearchParams(window.location.search).get('tab') || 'dashboard');
    window.addEventListener('popstate', showScreen);
    return () => window.removeEventListener('popstate', showScreen);
  }, []);

  // Page views for in-app screens (no-op unless analytics is configured and accepted)
  useEffect(() => {
    trackPageView('/', `?tab=${activeTab}`, { title: 'Smart Commute app' });
    const onConsent = () => trackPageView('/', `?tab=${activeTab}`, { title: 'Smart Commute app' });
    window.addEventListener(CONSENT_CHANGE_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, onConsent);
  }, [activeTab]);
  const [isConnected, setIsConnected] = useState(false);
  // True only AFTER a live-stream disconnect/connect failure (never on first paint)
  const [isConnectionLost, setIsConnectionLost] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Toast queue — capped so rapid events never bury the screen; each entry
  // owns its auto-dismiss timer so overlapping toasts can't cancel each other
  const [toasts, setToasts] = useState([]);
  const toastTimersRef = useRef(new Map());
  const nextToastIdRef = useRef(1);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
  };

  const showToast = (message, type = 'success') => {
    const id = nextToastIdRef.current++;
    // Keep the newest three notifications; older ones drop off automatically
    setToasts((prev) => [...prev, { id, message, type }].slice(-3));
    // Errors linger longer — failures need time to read and act on
    const duration = type === 'error' ? 6000 : 3500;
    const timer = setTimeout(() => dismissToast(id), duration);
    toastTimersRef.current.set(id, timer);
  };

  // Clear any pending toast timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  // Live Reports — async resource (loading/refreshing/error with stale-response guards)
  const reportsResource = useAsyncResource(
    () => listReports(),
    { errorMessage: 'Unable to load live student updates. Please check your connection and try again.' }
  );

  // Ride Groups — async resource
  const groupsResource = useAsyncResource(
    () => listGroups(),
    { errorMessage: 'Unable to load ride groups. Please check your connection and try again.' }
  );

  // Transit Search — on-demand resource (request params are supplied per search)
  const transitParamsRef = useRef({});
  const transitResource = useAsyncResource(
    () => searchTransit(transitParamsRef.current),
    { errorMessage: 'Unable to search the transit network. Please check your connection and try again.' }
  );

  // Day 10 — PWA analytics: device-local metrics (install prompts, offline
  // periods, cache hit/miss rates, service-worker errors) for the Analytics
  // screen. Reads come from services/pwaAnalytics — no backend involved.
  const analyticsResource = useAsyncResource(
    () => readAnalyticsSnapshot(),
    { errorMessage: 'Unable to read the metrics stored on this device. Check that site storage is allowed and try again.' }
  );

  // Day 14 — Student Account: verify any stored session against
  // GET /api/auth/me on launch. Returns null when signed out (or when the
  // token was rejected — fetchCurrentUser clears it), and only network/
  // server failures become a retryable error state.
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [authSubmitError, setAuthSubmitError] = useState(null);
  const [lastVerifiedAt, setLastVerifiedAt] = useState(null);
  const isProcessingAuthCallbackRef = useRef(false);
  const sessionResource = useAsyncResource(
    async () => {
      const session = await fetchCurrentUser();
      setLastVerifiedAt(session ? new Date().toISOString() : null);
      return session;
    },
    { initialData: readAuthSession(), errorMessage: 'Unable to verify your saved session. Check your connection and try again.' }
  );

  // Listen for Supabase Authentication callbacks (Magic Link or Google OAuth)
  useEffect(() => {
    // Surface any OAuth redirect error
    if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('error=')) {
      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const errorDesc = hashParams.get('error_description') || hashParams.get('error') || 'Authentication failed';
        showToast(decodeURIComponent(errorDesc.replace(/\+/g, ' ')), 'error');
        window.history.replaceState(null, '', window.location.pathname + (window.location.search || ''));
      } catch (err) {
        console.warn('Error parsing auth hash error:', err);
      }
      sessionResource.load();
      return;
    }

    // Direct extraction of access_token from hash (Immediate & robust)
    const processHashTokens = async () => {
      if (typeof window === 'undefined') return false;
      const hash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
      if (!hash) return false;
      const hashParams = new URLSearchParams(hash);
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');

      if (!accessToken) return false;

      try {
        const session = await signInWithSupabaseToken(accessToken);
        sessionResource.setData(session);
        setLastVerifiedAt(new Date().toISOString());

        if (isSupabaseConfigured && supabase) {
          supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken || '',
          }).catch(() => {});
        }

        window.history.replaceState(null, '', window.location.pathname + (window.location.search || ''));
        navigateToScreen('account');
        showToast(`Welcome! You are signed in as ${session.user.full_name}.`, 'success');
        return true;
      } catch (err) {
        console.warn('Backend hash token sync error:', err);
      }

      window.history.replaceState(null, '', window.location.pathname + (window.location.search || ''));
      showToast('Authentication link was invalid or has expired. Please try again.', 'error');
      sessionResource.load();
      return true;
    };

    // Direct exchange of PKCE query code (?code=...)
    const processQueryCode = async () => {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (!code || !isSupabaseConfigured || !supabase) return false;

      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error && data?.session?.access_token) {
          const session = await signInWithSupabaseToken(data.session.access_token);
          sessionResource.setData(session);
          setLastVerifiedAt(new Date().toISOString());

          params.delete('code');
          const newSearch = params.toString() ? `?${params.toString()}` : '';
          window.history.replaceState(null, '', window.location.pathname + newSearch);
          navigateToScreen('account');
          showToast(`Welcome! You are signed in as ${session.user.full_name}.`, 'success');
          return true;
        }
      } catch (err) {
        console.warn('PKCE exchange error:', err);
      }

      sessionResource.load();
      return true;
    };

    const hasHash = typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('access_token');
    const hasCode = typeof window !== 'undefined' && window.location.search && window.location.search.includes('code=');

    if (hasHash) {
      if (isProcessingAuthCallbackRef.current) return;
      isProcessingAuthCallbackRef.current = true;
      processHashTokens();
    } else if (hasCode) {
      if (isProcessingAuthCallbackRef.current) return;
      isProcessingAuthCallbackRef.current = true;
      processQueryCode();
    } else {
      sessionResource.load();
    }

    if (isSupabaseConfigured && supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') setIsResetPasswordOpen(true);
        if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.access_token) {
          signInWithSupabaseToken(session.access_token)
            .then((appSession) => sessionResource.setData(appSession))
            .catch(() => {});
        }
      });

      return () => {
        subscription?.unsubscribe();
      };
    }
  }, []);

  // Client-side personalization preferences (device-local, no backend sync)
  const [appPreferences, setAppPreferences] = useState(() => readAppPreferences());

  // Day 7 — Device Alerts: browser notification permission state.
  // Starts as 'loading' and resolves on mount (covers browsers where the
  // Notification API is missing — the service reports 'unsupported').
  const [deviceAlertPermission, setDeviceAlertPermission] = useState('loading');
  const [isPermissionRequestPending, setIsPermissionRequestPending] = useState(false);
  const [isSendingTestAlert, setIsSendingTestAlert] = useState(false);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

  // Day 8 — PWA Share Target: content shared INTO the app from the OS share
  // sheet. Consumed once by the report composer, then cleared.
  // "Forgot password": the emailed link lands here and asks for a new one
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  );
  const [sharedReportPrefill, setSharedReportPrefill] = useState(null);
  const [sharedPrefillKey, setSharedPrefillKey] = useState(0);

  // PWA status — connectivity + pending service-worker update
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  // Browser connectivity transitions (online/offline events)
  useEffect(() => {
    // Day 10 — drop any offline period left open by a previous session (its
    // duration is unknowable) and start counting when launching offline.
    beginAnalyticsSession({
      isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
    });

    const handleOffline = () => {
      setIsOffline(true);
      beginOfflinePeriod();
      refreshAnalyticsSnapshot();
      showToast('You are offline — live data is unavailable until you reconnect.', 'warning');
    };
    const handleOnline = () => {
      setIsOffline(false);
      endOfflinePeriod();
      refreshAnalyticsSnapshot();
      showToast('Back online — live data is available again.', 'success');
      // Day 11 — deliver reports that were queued while offline (no-op when
      // the queue is empty; the sync ref prevents double-flush).
      handleSyncQueue();
      reportsResource.load();
      groupsResource.load();
      const socket = getSocket();
      if (!socket.connected) socket.connect();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Day 10 — PWA analytics: consume service-worker metric messages (cache
  // lookups, worker errors) and the browser's install confirmation, then
  // refresh the Analytics snapshot. Coalesced inside watchAnalytics.
  useEffect(() => {
    const stopWatching = watchAnalytics(() => refreshAnalyticsSnapshot());
    const handleInstalled = () => {
      markInstalled();
      refreshAnalyticsSnapshot();
    };
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      stopWatching();
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Service-worker update flow (registerSW.js dispatches this event)
  useEffect(() => {
    const handleSwUpdate = () => setSwUpdateAvailable(true);
    window.addEventListener('swUpdateAvailable', handleSwUpdate);
    return () => window.removeEventListener('swUpdateAvailable', handleSwUpdate);
  }, []);

  const handleApplyUpdate = () => window.location.reload();

  // Day 7 — resolve permission state on mount and keep it live when the user
  // changes it in browser site settings (feature-detected; no-op when unsupported)
  useEffect(() => {
    setDeviceAlertPermission(getDeviceAlertPermission());
    const stopWatching = watchDeviceAlertPermission(setDeviceAlertPermission);
    return stopWatching;
  }, []);

  // Day 8 — PWA Share Target: consume shared content on mount (sessionStorage
  // fallback) and live via the service-worker message channel. New payloads
  // arm the report composer prefill; the user applies or dismisses it.
  useEffect(() => {
    const applySharedPayload = (payload) => {
      if (!payload) return;
      const hasContent = [payload.title, payload.text, payload.url]
        .some((part) => typeof part === 'string' && part.trim().length > 0);
      if (!hasContent) return;
      setSharedReportPrefill(payload);
      setSharedPrefillKey((key) => key + 1);
      if (activeTab === 'installshare') {
        showToast('Shared content is ready to attach to a report.', 'info');
      }
    };

    const stopWatchingDeliveries = watchShareTargetDeliveries(applySharedPayload);

    // Fallback for launches where the SW message raced the page load: read
    // any payload stashed by the SW before the page subscribed.
    const stored = getShareTargetData();
    if (stored) {
      applySharedPayload(stored);
      clearShareTargetData();
    }

    return stopWatchingDeliveries;
  }, []);

  const handleInstallApp = async () => {
    const outcome = await promptInstall();
    // Day 10 — record the outcome for PWA Analytics (device-local only).
    recordInstallOutcome(outcome);
    refreshAnalyticsSnapshot();
    if (outcome === 'accepted') {
      showToast('Thanks! The app is being installed on your device.', 'success');
    } else if (outcome === 'dismissed') {
      showToast('Install dismissed — you can add the app from your browser menu anytime.', 'info');
    } else if (outcome === 'unavailable' && isAppleTouchDevice()) {
      showToast('On iPhone or iPad: tap the Share button in your browser, then “Add to Home Screen”.', 'info');
    } else if (outcome === 'unavailable') {
      // Honest fallback: one-tap install cannot run here — point at the
      // manual steps that already exist on the Day 8 Install & Share screen.
      showToast('One-tap install is not available right now — open Install & Share for manual steps.', 'info');
    }
  };

  // Day 8 — act on content shared into the app from the OS share sheet.
  // The actual prefill runs inside the report composer (sharedPrefill);
  // here we just open it and manage dismissal.
  const handleUseSharedInReport = () => {
    setIsReportModalOpen(true);
  };

  const handleDismissSharedReport = () => {
    setSharedReportPrefill(null);
    clearShareTargetData();
    showToast('Shared content dismissed.', 'info');
  };

  // Apply a partial preference change with immediate UI feedback
  const handlePreferenceChange = (overrides) => {
    const next = writeAppPreferences(overrides);
    setAppPreferences(next);
    const [key, value] = Object.entries(overrides)[0] || [];
    const labels = {
      showDashboardOverview: `Dashboard overview ${next.showDashboardOverview ? 'shown' : 'hidden'}`,
      liveReportToasts: `Live report notifications ${next.liveReportToasts ? 'enabled' : 'muted'}`,
      deviceAlerts: `Device alerts ${next.deviceAlerts ? 'enabled' : 'disabled'}`,
      quietHoursEnabled: `Quiet hours ${next.quietHoursEnabled ? 'enabled' : 'disabled'}`,
      quietHoursStart: `Quiet hours now run ${next.quietHoursStart}–${next.quietHoursEnd}`,
      quietHoursEnd: `Quiet hours now run ${next.quietHoursStart}–${next.quietHoursEnd}`,
    };
    showToast(labels[key] || 'Preference updated.', 'info');
  };

  // Day 7 — request browser notification permission (must run inside a user gesture)
  const handleRequestDevicePermission = async () => {
    if (isPermissionRequestPending) return;
    setIsPermissionRequestPending(true);
    try {
      const resolved = await requestDeviceAlertPermission();
      setDeviceAlertPermission(resolved);
      if (resolved === 'granted') {
        showToast('Device alerts enabled for this browser.', 'success');
      } else if (resolved === 'denied') {
        showToast('Notifications are blocked — allow them in your browser site settings.', 'error');
      } else if (resolved === 'unsupported') {
        showToast('This browser does not support device alerts.', 'error');
      } else {
        showToast('Permission request dismissed — you can enable device alerts anytime.', 'info');
      }
    } catch {
      showToast('The browser could not complete the permission request. Try again.', 'error');
    } finally {
      setIsPermissionRequestPending(false);
    }
  };

  // Day 7 — fire a local test notification (granted permission required)
  const handleSendTestAlert = async () => {
    setIsSendingTestAlert(true);
    try {
      const shown = await showDeviceNotification({
        title: 'Test device alert',
        body: 'Device alerts are working. Live disruption reports will appear like this while the app is in the background.',
        tag: 'device-alert-test',
      });
      if (shown) {
        showToast('Test alert shown on this device.', 'success');
      } else if (getDeviceAlertPermission() === 'unsupported') {
        showToast('This browser does not support device alerts.', 'error');
      } else if (getDeviceAlertPermission() !== 'granted') {
        showToast('Allow notifications before sending a test alert.', 'error');
      } else {
        showToast('This browser blocked the test notification.', 'error');
      }
    } finally {
      setIsSendingTestAlert(false);
    }
  };

  const handlePreferenceReset = () => {
    setAppPreferences(resetAppPreferences());
    showToast('Preferences restored to defaults.', 'info');
  };

  // My Commutes — on-device saved commute list (loads/reloads from storage)
  const savedCommutesResource = useAsyncResource(
    () => readSavedCommutes(),
    { errorMessage: 'Unable to load saved commutes from this device. Check that site storage is allowed and try again.' }
  );

  const reports = reportsResource.data || [];
  const groups = groupsResource.data || [];
  const savedCommutes = savedCommutesResource.data || [];

  // Day 12 — notification read state lives at App level so the unread count
  // can drive both the Notifications screen and navigation badges. Hydrated
  // from device-local storage and persisted on every change (bounded,
  // failure-safe — see utils/uiPreferences.js).
  const [notificationReadIds, setNotificationReadIds] = useState(() =>
    readNotificationReadIds()
  );

  useEffect(() => {
    writeNotificationReadIds(notificationReadIds);
  }, [notificationReadIds]);

  const handleToggleNotificationRead = (id) => {
    setNotificationReadIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleMarkAllNotificationsRead = () => {
    const unread = reports.filter((report) => !notificationReadIds.has(report.id)).length;
    setNotificationReadIds(() => new Set(reports.map((report) => report.id)));
    if (unread > 0) {
      showToast(
        `Marked ${unread} notification${unread === 1 ? '' : 's'} as read.`,
        'success'
      );
    }
  };

  const unreadNotificationsCount = reports.filter(
    (report) => !notificationReadIds.has(report.id)
  ).length;

  // Transit Search query state (draft is preserved while navigating between screens)
  const [transitQuery, setTransitQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState(() => readRecentSearches());

  // Planner Form State
  const [formData, setFormData] = useState(() => ({
    ...tripFromProfile(sessionResource.data?.user),
    desiredArrivalTime: nextArrivalTime(),
    preferredModes: ['train', 'metro', 'bus', 'auto', 'walk'],
    preference: 'balanced',
    walkingToleranceMinutes: 20,
    maxBudgetRupees: 100
  }));

  // The default arrival time follows the clock until the student picks their own
  const autoArrivalRef = useRef(formData.desiredArrivalTime);
  useEffect(() => {
    if (formData.desiredArrivalTime !== autoArrivalRef.current) autoArrivalRef.current = null;
  }, [formData.desiredArrivalTime]);
  useEffect(() => {
    const timer = setInterval(() => {
      const previous = autoArrivalRef.current;
      if (!previous || !isArrivalOutdated(previous)) return;
      const next = nextArrivalTime();
      autoArrivalRef.current = next;
      setFormData((prev) => (prev.desiredArrivalTime === previous ? { ...prev, desiredArrivalTime: next } : prev));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Results State
  const [planResult, setPlanResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  // The setup the current routes were planned for, to tell when they are out of date
  const [plannedSetup, setPlannedSetup] = useState(null);

  // Live Reports modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Travel Together modal state
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isSubmittingGroup, setIsSubmittingGroup] = useState(false);

  // Feedback State
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackRecId, setFeedbackRecId] = useState(null);

  // (showToast/dismissToast are defined with the toast queue above)

  // Initial Data & Socket Setup
  useEffect(() => {
    // 1. Fetch initial reports and ride groups (each resource guards against stale responses)
    reportsResource.load();
    groupsResource.load();
    savedCommutesResource.load();
    analyticsResource.load();
    // Day 14 — session verification handled in dedicated auth effect

    // 2. Setup Socket.IO
    const socket = getSocket();
    let needsResync = false;
    let isLive = false;

    socket.on('connect', () => {
      // Events sent while disconnected are gone, and a failed first load stays
      // failed, so re-read once the server is reachable again
      if (needsResync) {
        reportsResource.load();
        groupsResource.load();
        handleSyncQueue();
      }
      needsResync = false;
      isLive = true;
      setIsConnected(true);
      setIsConnectionLost(false);
      socket.emit('join_commute_channel', { area: 'mumbai_general' });
    });

    socket.on('disconnect', (reason) => {
      needsResync = true;
      // Only notify on a real transition — never on first paint or repeats
      if (isLive) showToast('Live updates disconnected — reconnecting automatically.', 'warning');
      isLive = false;
      setIsConnected(false);
      setIsConnectionLost(true);
      // socket.io does not retry by itself when the server closed the connection
      if (reason === 'io server disconnect') socket.connect();
    });

    socket.on('connect_error', () => {
      needsResync = true;
      setIsConnected(false);
      setIsConnectionLost(true);
    });

    socket.on('live_report_created', (newReport) => {
      reportsResource.setData((prev) => [newReport, ...(prev || []).filter(r => r.id !== newReport.id)]);
      // Respect the user's notification preferences (read fresh each event
      // because this handler outlives renders). Day 13 — quiet hours mute
      // BOTH pop-up paths; the report itself is still added to the feed.
      const prefs = readAppPreferences();
      const mutedByQuietHours = isQuietHoursActive(prefs);
      if (prefs.liveReportToasts && !mutedByQuietHours) {
        showToast(`⚠ Live Report from ${newReport.area}: ${newReport.message.substring(0, 50)}...`, 'warning');
      }
      // Day 7 — mirror the report as an OS-level alert, but only while the
      // app is NOT focused (no duplicate noise while actively using it).
      if (
        prefs.deviceAlerts &&
        !mutedByQuietHours &&
        !document.hasFocus() &&
        getDeviceAlertPermission() === 'granted'
      ) {
        showDeviceNotification({
          title: `Live report — ${newReport.area}`,
          body: newReport.message,
          tag: `live-report-${newReport.id}`,
        });
      }
    });

    socket.on('live_report_updated', (updatedReport) => {
      reportsResource.setData((prev) => (prev || []).map(r => r.id === updatedReport.id ? { ...r, ...updatedReport } : r));
    });

    socket.on('live_report_expired', ({ id }) => {
      reportsResource.setData((prev) => (prev || []).filter(r => r.id !== id));
    });

    socket.on('live_report_deleted', ({ id }) => {
      reportsResource.setData((prev) => (prev || []).filter(r => r.id !== id));
    });

    socket.on('demo_reset', ({ freshReports }) => {
      if (freshReports) reportsResource.setData(freshReports);
      groupsResource.load();
      showToast('Demo environment reset successfully', 'info');
    });

    // 3. Auto-plan default commute on first load
    handlePlan(true);

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('live_report_created');
      socket.off('live_report_updated');
      socket.off('live_report_expired');
      socket.off('live_report_deleted');
      socket.off('demo_reset');
    };
  }, []);

  // Execute Commute Planning (ref-guarded against duplicate rapid submissions)
  // `setupOverride` plans an explicit setup (e.g. from My Commutes) without
  // waiting for the planner form state to re-render.
  const planInFlightRef = useRef(false);
  const handlePlan = async (isInitial = false, setupOverride = null) => {
    if (planInFlightRef.current) return; // ignore duplicate submissions
    planInFlightRef.current = true;
    setIsLoading(true);
    try {
      const data = await requestPlan(setupOverride || formData);
      if (data && (data.success || data.recommendation)) {
        setPlanResult(data);
        setPlannedSetup(setupOverride || formData);
        const bestRoute = data.recommendation?.route;
        setSelectedRouteId(bestRoute?.id || null);
        if (!isInitial) {
          if (bestRoute) {
            const optionCount = Number.isFinite(data.allCandidatesCount)
              ? data.allCandidatesCount
              : 1 + (data.alternatives?.length || 0);
            // An estimated fare is said to be one, as the route cards show it with ≈
            const about = bestRoute.legs?.some((leg) => leg.fareApprox) ? 'about ' : '';
            const fareNote = Number.isFinite(bestRoute.fareRupees) ? `, ${about}₹${bestRoute.fareRupees}` : '';
            showToast(`${optionCount} route${optionCount === 1 ? '' : 's'} found. Best: ${bestRoute.title}${fareNote}.`);
          } else {
            showToast('No routes matched your selected modes and budget.', 'warning');
          }
        }
      }
    } catch (err) {
      if (!isInitial) showToast(err.message, 'error');
    } finally {
      planInFlightRef.current = false;
      setIsLoading(false);
    }
  };

  // Signing in, signing out or editing the profile moves From and To along with
  // it, leaving alone whatever the student has since changed by hand
  const profileTrip = tripFromProfile(sessionResource.data?.user);
  const autoTripRef = useRef(profileTrip);
  useEffect(() => {
    const previous = autoTripRef.current;
    autoTripRef.current = profileTrip;
    const changed = Object.keys(profileTrip).filter(
      (field) => formData[field] === previous[field] && profileTrip[field] !== previous[field]
    );
    if (changed.length === 0) return;
    const next = { ...formData, ...Object.fromEntries(changed.map((field) => [field, profileTrip[field]])) };
    setFormData(next);
    handlePlan(true, next);
  }, [profileTrip.origin, profileTrip.destination]);

  // Live Report Actions
  const handleCreateReport = async (reportData) => {
    if (isSubmittingReport) return; // prevent duplicate submissions
    setIsSubmittingReport(true);
    try {
      await createReport(reportData);
      // Without the live stream the new report would not appear by itself
      reportsResource.load();
      setIsReportModalOpen(false);
      announceThankYou('alert');
      return true;
    } catch (err) {
      if (err?.isNetwork) {
        // Day 11 — the connection dropped: save the report locally instead of
        // losing it; it is delivered automatically when connectivity returns.
        const next = enqueueReport(reportData);
        if (next) {
          setQueue(next);
          setIsReportModalOpen(false);
          showToast(
            "Saved to your Offline Queue — it will send automatically once you're back online.",
            'warning'
          );
          return true;
        } else {
          showToast(`${err.message} Your report was not saved.`, 'error');
        }
      } else {
        showToast(err.message, 'error');
      }
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Day 11 — offline report queue: state + delivery via the existing
  // createReport contract (device-local until synced).
  const [queue, setQueue] = useState(() => readQueueState());
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const queueSyncRef = useRef(false);

  const handleSyncQueue = async () => {
    if (queueSyncRef.current) return;
    queueSyncRef.current = true;
    setIsSyncingQueue(true);
    try {
      const result = await syncQueue();
      setQueue(result.state);
      if (result.sent > 0 && result.failed === 0) {
        showToast(
          result.pending > 0
            ? `Sent ${result.sent} queued report${result.sent === 1 ? '' : 's'} — the rest follow when the connection is stable.`
            : `Sent ${result.sent} queued report${result.sent === 1 ? '' : 's'}!`,
          'success'
        );
      } else if (result.sent > 0) {
        showToast(
          `Sent ${result.sent} report${result.sent === 1 ? '' : 's'}; ${result.failed} could not be delivered — review them in Offline Queue.`,
          'warning'
        );
      } else if (result.failed > 0) {
        showToast(
          `${result.failed} queued report${result.failed === 1 ? '' : 's'} could not be delivered — review them in Offline Queue.`,
          'error'
        );
      } else if (result.stoppedOffline) {
        showToast('Still offline — queued reports will send when you reconnect.', 'info');
      }
      // Nothing pending → stay silent (this also runs on every app load).
    } catch {
      showToast('Could not sync the offline queue right now.', 'error');
    } finally {
      queueSyncRef.current = false;
      setIsSyncingQueue(false);
    }
  };

  const handleDiscardQueuedReport = (id) => {
    const next = removeQueuedReport(id);
    if (next) {
      setQueue(next);
      showToast('Report discarded.');
    } else {
      showToast('Could not update the queue — device storage is unavailable.', 'error');
    }
  };

  const handleRetryQueuedReport = (id) => {
    const next = retryQueuedReport(id);
    if (next) {
      setQueue(next);
      showToast('Report will try to send again on the next sync.', 'info');
    } else {
      showToast('Could not update the queue — device storage is unavailable.', 'error');
    }
  };

  // Day 11 — deliver reports left over from a previous session (silent no-op
  // when the queue is empty).
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
      handleSyncQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmReport = async (id) => {
    try {
      await voteStillHappening(id);
      reportsResource.load();
      showToast('Thank you! Marked report as still active.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleContradictReport = async (id) => {
    try {
      await voteCleared(id);
      reportsResource.load();
      showToast('Thank you! Noted that disruption has cleared.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Travel Together Actions
  const handleCreateGroup = async (groupData) => {
    if (isSubmittingGroup) return; // prevent duplicate submissions
    setIsSubmittingGroup(true);
    try {
      await createGroup(groupData);
      setIsGroupModalOpen(false);
      await groupsResource.load();
      showToast('Ride group created.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setIsSubmittingGroup(false);
    }
  };

  const handleJoinGroup = async (groupId) => {
    try {
      await joinGroup(groupId);
      await groupsResource.load();
      showToast('You joined the ride group.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Refresh helpers — surface background-refresh failures instead of silently
  // keeping stale data (useAsyncResource keeps loaded data on refresh errors)
  const handleRefreshReports = async () => {
    const result = await reportsResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not refresh live alerts — showing the previously loaded reports.', 'warning');
    }
    return result;
  };

  const handleRefreshGroups = async () => {
    const result = await groupsResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not refresh ride groups — showing the previously loaded groups.', 'warning');
    }
    return result;
  };

  // Day 10 — re-read device-local analytics after recording an event
  const refreshAnalyticsSnapshot = async () => {
    try {
      analyticsResource.setData(await readAnalyticsSnapshot());
    } catch {
      // Storage became unavailable mid-session — keep the last snapshot.
    }
  };

  // Day 10 — manual refresh from the Analytics screen
  const handleRefreshAnalytics = async () => {
    const result = await analyticsResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not re-read analytics — showing the last recorded metrics.', 'warning');
    }
    return result;
  };

  // Day 14 — Student Account actions. Every call goes through the real
  // /api/auth endpoints (services/auth.js); failures land in the form's
  // error alert instead of being swallowed.
  const handleSignIn = async (credentials) => {
    if (isSubmittingAuth) return; // ignore double-submit while a request runs
    setIsSubmittingAuth(true);
    setAuthSubmitError(null);
    try {
      const session = await signIn(credentials);
      sessionResource.setData(session);
      setLastVerifiedAt(new Date().toISOString());
      showToast('Signed in.', 'success');
    } catch (err) {
      setAuthSubmitError(err?.message || 'Unable to sign in right now. Please try again.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleGoogleSignIn = async (credential) => {
    if (isSubmittingAuth) return;
    setIsSubmittingAuth(true);
    setAuthSubmitError(null);
    try {
      const session = await signInWithGoogle(credential);
      sessionResource.setData(session);
      setLastVerifiedAt(new Date().toISOString());
      showToast('Signed in with Google.', 'success');
    } catch (err) {
      setAuthSubmitError(err?.message || 'Google sign-in didn’t work. Use your email and password instead.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleRegisterAccount = async (payload) => {
    if (isSubmittingAuth) return;
    setIsSubmittingAuth(true);
    setAuthSubmitError(null);
    try {
      const session = await registerAccount(payload);
      sessionResource.setData(session);
      setLastVerifiedAt(new Date().toISOString());
      showToast("Account created — you're signed in!", 'success');
    } catch (err) {
      setAuthSubmitError(err?.message || 'Unable to create the account right now. Please try again.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleSignOut = () => {
    signOut();
    if (isSupabaseConfigured && supabase) {
      // Otherwise the persisted Supabase session signs the student back in.
      supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    sessionResource.setData(null);
    setLastVerifiedAt(null);
    setAuthSubmitError(null);
    showToast('Signed out — you are browsing as a guest on this device.', 'info');
  };

  const handleRetrySessionCheck = () => {
    setAuthSubmitError(null);
    return sessionResource.load();
  };

  // Day 14 — the backend rejected the stored token (401): drop back to guest
  // state everywhere and explain why, so the UI never pretends to be signed in.
  useEffect(() => {
    const handleSessionExpired = () => {
      sessionResource.setData(null);
      setLastVerifiedAt(null);
      showToast('Your session expired — please sign in again.', 'warning');
    };
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  // Follow sign-in and sign-out made in another tab, so this one never keeps
  // showing an account whose session is gone
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== AUTH_SESSION_KEY && event.key !== null) return;
      sessionResource.setData(readAuthSession());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Day 10 — clear recorded analytics after the screen's confirmation dialog
  const handleResetAnalytics = () => {
    const didReset = resetAnalytics();
    if (didReset) {
      analyticsResource.setData(null);
      analyticsResource.load(); // re-read and supersede any in-flight load
      showToast('Analytics cleared from this device.', 'success');
    } else {
      showToast('Could not clear analytics — site storage is unavailable.', 'error');
    }
  };

  // Reconnect the live stream after a dropped/failed socket connection
  const handleReconnect = () => {
    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
      showToast('Reconnecting to the live student stream…', 'info');
    }
  };

  // Transit Search Action
  const handleTransitSearch = async (rawQuery) => {
    const q = (rawQuery || '').trim();
    if (!q) return; // empty queries never reach the API
    // Avoid duplicate in-flight requests for the same query (double-submit)
    if (transitResource.status === 'loading' && transitParamsRef.current.q === q) return;
    setRecentSearches(rememberSearch(q));
    transitParamsRef.current = { q };
    const result = await transitResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not update results — showing the previous search results.', 'warning');
    }
  };

  // Re-run the current transit query (refresh button) with the same guards
  const handleTransitRefresh = async () => {
    if (!transitParamsRef.current.q || transitResource.status === 'loading') return;
    const result = await transitResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not update results — showing the previous search results.', 'warning');
    }
  };

  // Re-run a remembered search from the recent-search chips
  const handleSelectRecentSearch = (q) => {
    setTransitQuery(q);
    handleTransitSearch(q);
  };

  // Dashboard recent-search chip: jump to Transit Search and run the query
  const handleDashboardRecentSearch = (q) => {
    navigateToScreen('transit');
    handleSelectRecentSearch(q);
  };

  const handleClearRecentSearches = () => {
    setRecentSearches(clearRecentSearches());
    showToast('Recent searches cleared.', 'info');
  };

  // Hand a searched stop over to the planner (cross-screen hand-off)
  const handleUseAsOrigin = (place) => {
    setFormData((prev) => ({ ...prev, origin: place }));
    navigateToScreen('planner');
    showToast(`Starting point set to "${place}". Press Plan My Commute to update the route.`);
  };

  const handleUseAsDestination = (place) => {
    setFormData((prev) => ({ ...prev, destination: place }));
    navigateToScreen('planner');
    showToast(`Destination set to "${place}". Press Plan My Commute to update the route.`);
  };

  // ─── My Commutes (saved commute setups, stored on this device) ───────────
  const currentCommuteSignature = commuteSignature(formData);
  const isCurrentCommuteSaved = isCommuteSaved(savedCommutes, formData);

  // Persist the current planner setup (duplicates collapse by signature)
  const handleSaveCommute = () => {
    try {
      const next = saveCommute(formData);
      savedCommutesResource.setData(next);
      showToast('Commute saved to My Commutes.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveSavedCommute = (id) => {
    try {
      const next = removeSavedCommute(id);
      savedCommutesResource.setData(next);
      showToast('Saved commute removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Load a saved setup into the planner and run it immediately
  const handlePlanCommute = async (commute) => {
    if (planInFlightRef.current) return; // a plan request is already running
    const setup = {
      origin: commute.origin,
      destination: commute.destination,
      desiredArrivalTime: commute.desiredArrivalTime,
      preferredModes: commute.preferredModes,
      preference: commute.preference,
      walkingToleranceMinutes: commute.walkingToleranceMinutes,
      maxBudgetRupees: commute.maxBudgetRupees,
    };
    setFormData((prev) => ({ ...prev, ...setup }));
    navigateToScreen('planner');
    showToast(`Loaded ${placeLabel(commute.origin)} → ${placeLabel(commute.destination)} into the planner.`, 'info');
    await handlePlan(false, setup);
  };

  // Re-read saved commutes from storage (e.g. after changes in another tab)
  const handleRefreshSavedCommutes = async () => {
    const result = await savedCommutesResource.load();
    if (!result?.ok && result?.keptData) {
      showToast('Could not re-read saved commutes — showing the loaded list.', 'warning');
    }
    return result;
  };

  // Retry the last transit search (keeps the original query parameters)
  const handleTransitRetry = () => {
    if (!transitParamsRef.current.q) return;
    if (transitResource.status === 'loading') return; // already in flight
    transitResource.load();
  };

  // Feedback Action
  const handleFeedbackSubmit = async (feedbackData) => {
    await sendFeedback(feedbackData);
    // The confirmation dialog (ThankYouHost) is announced by the feedback form itself.
  };

  // Render helper for active feature page
  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <MainDashboardPage
            onNavigate={navigateToScreen}
            reportsCount={reports.length}
            onInstallApp={handleInstallApp}
            canInstall={canInstall}
            isInstalled={isInstalled}
            onShare={() => {
              if (typeof navigator !== 'undefined' && navigator.share) {
                navigator.share({
                  title: 'Smart Student Companion',
                  text: 'All-in-one student platform for Mumbai and Navi Mumbai academics, commute routes, and peer travel.',
                  url: window.location.origin
                }).catch(() => {});
              } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(window.location.origin);
                showToast('Link copied to clipboard!');
              }
            }}
          />
        );

      case 'academics':
        return (
          <AcademicsPage
            onNavigate={navigateToScreen}
            onNotify={showToast}
            subTab={academicsSubTab}
            onSubTabChange={setAcademicsSubTab}
          />
        );

      case 'alerts':
      case 'feed':
      case 'livealerts':
      case 'studyplanner':
        return <StudyPlannerPage onNavigate={navigateToScreen} onNotify={showToast} />;

      case 'planner':
        return (
          <PlannerPage
            formData={formData}
            setFormData={setFormData}
            onPlan={() => handlePlan(false)}
            isPlanning={isLoading}
            planResult={planResult}
            showMap={activeTab === 'planner'}
            isPlanStale={Boolean(plannedSetup) && tripKey(formData) !== tripKey(plannedSetup)}
            selectedRouteId={selectedRouteId}
            setSelectedRouteId={setSelectedRouteId}
            onSaveCommute={handleSaveCommute}
            isCommuteSaved={isCurrentCommuteSaved}
            onOpenFeedback={(recId) => {
              setFeedbackRecId(recId);
              setIsFeedbackModalOpen(true);
            }}
            reports={reports}
            onConfirm={handleConfirmReport}
            onContradict={handleContradictReport}
            onOpenCreateReport={() => setIsReportModalOpen(true)}
            isConnected={isConnected}
            isLoadingInitial={reportsResource.isLoading}
            loadError={reportsResource.loadError}
            onRetryLoad={reportsResource.load}
            isRefreshing={reportsResource.isRefreshing}
            onRefresh={handleRefreshReports}
            savedCommutesCount={savedCommutes.length}
            groupsCount={groups.length}
            recentSearches={recentSearches}
            onSelectRecent={handleDashboardRecentSearch}
            onNavigate={navigateToScreen}
            subTab={plannerSubTab}
            onSubTabChange={setPlannerSubTab}
            showDashboardOverview={appPreferences.showDashboardOverview}
            savedCommutes={savedCommutes}
            savedCommutesLoading={savedCommutesResource.isLoading}
            savedCommutesRefreshing={savedCommutesResource.isRefreshing}
            savedCommutesError={savedCommutesResource.loadError}
            onRefreshSavedCommutes={handleRefreshSavedCommutes}
            onPlanCommute={handlePlanCommute}
            onRemoveCommute={handleRemoveSavedCommute}
            activeSignature={currentCommuteSignature}
            transitQuery={transitQuery}
            onTransitQueryChange={setTransitQuery}
            onTransitSearch={handleTransitSearch}
            transitStatus={transitResource.status}
            transitResult={transitResource.data}
            transitError={transitResource.error}
            onTransitRetry={handleTransitRetry}
            onTransitRefresh={handleTransitRefresh}
            onClearRecentSearches={handleClearRecentSearches}
            onUseAsOrigin={handleUseAsOrigin}
            onUseAsDestination={handleUseAsDestination}
            isConnectionLost={isConnectionLost}
            onReconnect={handleReconnect}
          />
        );

      case 'together':
        return (
          <TravelTogetherPage
            groups={groups}
            onJoinGroup={handleJoinGroup}
            onOpenCreateGroup={() => setIsGroupModalOpen(true)}
            isLoading={groupsResource.isLoading}
            loadError={groupsResource.loadError}
            onRetryLoad={groupsResource.load}
            isRefreshing={groupsResource.isRefreshing}
            onRefresh={handleRefreshGroups}
            subTab={travelSubTab}
            onSubTabChange={setTravelSubTab}
            onNavigate={navigateToScreen}
            onNotify={showToast}
          />
        );

      case 'notifications':
        return (
          <NotificationsPage
            reports={reports}
            isLoading={reportsResource.isLoading}
            loadError={reportsResource.loadError}
            onRetryLoad={reportsResource.load}
            isRefreshing={reportsResource.isRefreshing}
            onRefresh={handleRefreshReports}
            isConnectionLost={isConnectionLost}
            onReconnect={handleReconnect}
            readIds={notificationReadIds}
            onToggleRead={handleToggleNotificationRead}
            onMarkAllRead={handleMarkAllNotificationsRead}
            unreadCount={unreadNotificationsCount}
          />
        );

      case 'devicealerts':
        return (
          <DeviceAlertsPage
            permission={deviceAlertPermission}
            isPermissionPending={isPermissionRequestPending}
            onRequestPermission={handleRequestDevicePermission}
            isLiveSyncConnected={isConnected}
            isEnabled={appPreferences.deviceAlerts}
            onToggleEnabled={(value) => handlePreferenceChange({ deviceAlerts: value })}
            onSendTestAlert={handleSendTestAlert}
            isSendingTest={isSendingTestAlert}
            quietHoursEnabled={appPreferences.quietHoursEnabled}
            quietHoursStart={appPreferences.quietHoursStart}
            quietHoursEnd={appPreferences.quietHoursEnd}
          />
        );

      case 'installshare':
        return (
          <InstallShareHubPage
            installStatus={isInstalled ? 'installed' : canInstall ? 'available' : 'manual'}
            onInstallApp={handleInstallApp}
            onNotify={showToast}
            sharedReport={sharedReportPrefill}
            onUseSharedInReport={handleUseSharedInReport}
            onDismissShared={handleDismissSharedReport}
          />
        );

      case 'analytics':
        return (
          <AnalyticsPage
            snapshot={analyticsResource.data}
            isLoading={analyticsResource.isLoading}
            loadError={analyticsResource.loadError}
            onRetry={analyticsResource.load}
            isRefreshing={analyticsResource.isRefreshing}
            onRefresh={handleRefreshAnalytics}
            canInstall={canInstall}
            isInstalled={isInstalled}
            isOffline={isOffline}
            onResetAnalytics={handleResetAnalytics}
          />
        );

      case 'offlinequeue':
        return (
          <OfflineQueuePage
            items={queue.items}
            isOffline={isOffline}
            isSyncing={isSyncingQueue}
            onSync={handleSyncQueue}
            onDiscard={handleDiscardQueuedReport}
            onRetryItem={handleRetryQueuedReport}
            lastSyncedAt={queue.lastSyncedAt}
          />
        );

      case 'account':
        return (
          <AccountPage
            session={sessionResource.data}
            isHydrating={sessionResource.isLoading}
            hydrateError={sessionResource.loadError}
            onRetryHydrate={handleRetrySessionCheck}
            isRefreshingSession={sessionResource.isRefreshing}
            lastVerifiedAt={lastVerifiedAt}
            onSubmitSignIn={handleSignIn}
            onSubmitRegister={handleRegisterAccount}
            onSubmitGoogleCredential={handleGoogleSignIn}
            isSubmitting={isSubmittingAuth}
            submitError={authSubmitError}
            onDismissSubmitError={() => setAuthSubmitError(null)}
            onSignOut={handleSignOut}
            onPlanFromHome={handleUseAsOrigin}
            onProfileUpdated={(updatedUser) => {
              const current = sessionResource.data;
              if (current?.token) {
                sessionResource.setData({ ...current, user: updatedUser });
              } else {
                sessionResource.setData(updatedUser);
              }
            }}
          />
        );

      default:
        return (
          <NotFound 
            message="Unknown View"
            onNavigateHome={() => navigateToScreen('dashboard')}
          />
        );
    }
  };

  // Navbar props
  const navbarProps = {
    user: sessionResource?.data?.user || (sessionResource?.data?.email ? sessionResource?.data : null) || readAuthSession()?.user || null,
    activeTab,
    setActiveTab,
    onNavigateScreen: navigateToScreen,
    unreadNotificationsCount,
    onOpenPreferences: () => setIsPreferencesOpen(true),
    theme,
    onToggleTheme: handleToggleTheme,
    notifications: reports,
    notificationReadIds,
    onToggleNotificationRead: handleToggleNotificationRead,
    onMarkAllNotificationsRead: handleMarkAllNotificationsRead,
    onContradictNotification: handleContradictReport,
  };

  return (
    <>
      <MainLayout 
        navbarProps={navbarProps}
        layoutMode="single"
      >
        <PwaStatusBanner
          isOffline={isOffline}
          updateAvailable={swUpdateAvailable}
          onRefresh={handleApplyUpdate}
        />
        <InstallPromoBanner
          canInstall={canInstall}
          isInstalled={isInstalled}
          onInstallApp={handleInstallApp}
          onOpenHub={() => navigateToScreen('installshare')}
          activeTab={activeTab}
        />
        <FestiveCelebration />
        {/* Keyed per screen so each one eases in; the planner's aliases share one key to keep its state */}
        <div key={['alerts', 'feed', 'livealerts'].includes(activeTab) ? 'planner' : activeTab} className="page-enter">
          <ErrorBoundary resetKey={activeTab} onHome={() => navigateToScreen('dashboard')}>
            {renderTabContent()}
          </ErrorBoundary>
        </div>
      </MainLayout>

      {/* Floating notification region (dismissible queue) */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      <ThankYouHost onNavigate={navigateToScreen} />

      {/* Client-side personalization controls */}
      <PreferencesDialog
        isOpen={isPreferencesOpen}
        onClose={() => setIsPreferencesOpen(false)}
        preferences={appPreferences}
        onChange={handlePreferenceChange}
        onReset={handlePreferenceReset}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Modals */}
      <PasswordModal
        isReset
        isOpen={isResetPasswordOpen}
        onClose={() => setIsResetPasswordOpen(false)}
        onSubmit={async ({ next }) => {
          const { data } = (await supabase?.auth.getSession()) || {};
          if (!data?.session) throw new Error('That reset link has expired. Ask for a new one.');
          sessionResource.setData(await resetPassword(data.session.access_token, next));
          showToast('Password changed. You are signed in.', 'success');
        }}
      />

      <CreateReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onSubmit={handleCreateReport}
        isSubmitting={isSubmittingReport}
        sharedPrefill={sharedReportPrefill}
        prefillKey={sharedPrefillKey}
      />

      <CreateGroupModal
        isOpen={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        onSubmit={handleCreateGroup}
        isSubmitting={isSubmittingGroup}
        defaultDestination={profileTrip.destination}
      />

      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        onSubmit={handleFeedbackSubmit}
        recommendationId={feedbackRecId}
      />
    </>
  );
}
