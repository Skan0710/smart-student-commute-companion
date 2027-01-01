import React, { useEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  Compass,
  Users,
  Target,
  Calendar,
  CalendarDays,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  MapPin,
  Zap,
  Download,
  Share2,
  Radio,
} from 'lucide-react';
import { loadAcademicSnapshot } from '../services/academics';
import { loadCommunitySnapshot } from '../services/communityGoals';
import { readAuthSession } from '../utils/authSession';
import { leaveBy } from '../utils/leaveBy';
import { commuteMinutes } from '../services/commuteTime';
import { formatClockTime, formatStatus } from '../utils/formatters';
import { planForDate, readPlanAnswers, subjectsOf } from '../utils/savedPlan';
import { minutesInto, startOfDay } from '../utils/studySchedule';
import { annotateSchedule, greetingForHour } from '../utils/schedule';
import TripCard from '../components/TripCard';
import { holidayOn } from '../utils/holidays';
import useAsyncResource from '../hooks/useAsyncResource';
import useCountUp from '../hooks/useCountUp';
import { Alert, Button, SampleDataBanner } from '../components/ui';

const CARD_SURFACE =
  'bg-white dark:bg-slate-900 border border-[#d8d3c5] dark:border-white/[0.09] shadow-[0_1px_3px_rgba(31,36,33,0.06),0_12px_32px_-14px_rgba(31,36,33,0.12)] dark:shadow-none';

const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f5f0] dark:focus-visible:ring-offset-slate-950';

const STAT_ACCENTS = {
  blue: {
    chip: 'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400',
    link: 'text-blue-700 dark:text-blue-400',
    hover: 'hover:border-blue-400 dark:hover:border-blue-500',
  },
  burgundy: {
    chip: 'bg-[#800020]/10 dark:bg-blue-500/15 text-[#800020] dark:text-blue-300',
    link: 'text-[#800020] dark:text-blue-300',
    hover: 'hover:border-[#800020]/40 dark:hover:border-blue-400/50',
  },
  emerald: {
    chip: 'bg-emerald-50 dark:bg-emerald-900/40 text-[#586953] dark:text-emerald-400',
    link: 'text-[#586953] dark:text-emerald-400',
    hover: 'hover:border-[#586953]/40 dark:hover:border-emerald-500',
  },
  sage: {
    chip: 'bg-[#586953]/10 dark:bg-emerald-950/40 text-[#586953] dark:text-emerald-300',
    link: 'text-[#586953] dark:text-emerald-300',
    hover: 'hover:border-[#586953]/40 dark:hover:border-emerald-500',
  },
};

/** Circular progress that fills in after mount. Purely visual; the number sits beside it. */
function ProgressRing({ value, className = '' }) {
  const [filled, setFilled] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(Math.max(0, Math.min(100, value))));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 44 44" className={`w-11 h-11 -rotate-90 ${className}`} aria-hidden="true">
      <circle cx="22" cy="22" r={radius} fill="none" strokeWidth="4.5" className="stroke-slate-200 dark:stroke-white/15" />
      <circle
        cx="22"
        cy="22"
        r={radius}
        fill="none"
        strokeWidth="4.5"
        strokeLinecap="round"
        className="stroke-[#586953] dark:stroke-emerald-400"
        style={{
          strokeDasharray: circumference,
          strokeDashoffset: circumference * (1 - filled / 100),
          transition: 'stroke-dashoffset 900ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        }}
      />
    </svg>
  );
}

/** Clickable summary tile (a real button, so it is keyboard reachable). */
function StatCard({ accent, icon: Icon, label, value, suffix = '', caption, action, onClick, ring, index = 0 }) {
  const styles = STAT_ACCENTS[accent];
  const shown = useCountUp(value);
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ '--i': index + 2 }}
      className={`rise lift group text-left p-3 sm:p-5 rounded-2xl ${CARD_SURFACE} ${styles.hover} ${FOCUS_RING}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-tight">{label}</span>
        {typeof ring === 'number' ? (
          <ProgressRing value={ring} />
        ) : (
          <span className={`hidden sm:inline-flex p-2 rounded-xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${styles.chip}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
          {shown}
          {typeof shown === 'number' ? suffix : ''}
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400">{caption}</span>
      </div>
      <div className={`mt-2 text-xs ${styles.link} font-semibold group-hover:translate-x-1 transition-transform hidden sm:flex items-center gap-1`}>
        <span>{action}</span>
        <ArrowRight className="w-3 h-3" aria-hidden="true" />
      </div>
    </button>
  );
}

/** Titled card with an icon chip and a text action. */
function Panel({ icon: Icon, chipClass, title, action, onAction, actionClass, trailing, index = 0, children }) {
  return (
    <section
      style={{ '--i': index + 6 }}
      className={`rise card-glow p-5 sm:p-6 rounded-3xl ${CARD_SURFACE} space-y-4`}
      aria-label={title}
    >
      {/* On a narrow card the action drops below, rather than squeezing the title */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`p-2 rounded-xl shrink-0 ${chipClass}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
        </div>
        {trailing || (
          action && (
            <button
              type="button"
              onClick={onAction}
              className={`shrink-0 ml-auto inline-flex items-center gap-1 min-h-[44px] px-3 -mr-2 text-xs font-semibold rounded-xl hover:underline ${FOCUS_RING} ${actionClass}`}
            >
              {action}
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )
        )}
      </div>
      {children}
    </section>
  );
}

function RowSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3 animate-pulse" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-[58px] rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
      ))}
    </div>
  );
}

/** Empty states always offer the next step instead of dead-ending. */
function EmptyNote({ children, actionLabel, onAction }) {
  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 px-4 py-5 space-y-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">{children}</p>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/[0.09] text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-[#800020] dark:hover:border-white/25 active:scale-95 transition-all ${FOCUS_RING}`}
        >
          {actionLabel}
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Today briefing: greets the student, says what is next and shows whether the
 * network is currently disrupted. Everything here comes from data already on
 * the page (schedule, live report count); nothing is estimated.
 */
function TodayHero({ firstName, now, upNext, leave, holiday, scheduleKnown, reportsCount, trip, tripRoute, onNavigate }) {
  const greeting = greetingForHour(now.getHours());
  const dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  let briefing;
  if (upNext) {
    briefing = (
      <>
        <span className="font-bold text-white">{upNext.status === 'now' ? 'In session' : 'Up next'}:</span>{' '}
        {upNext.title}
        {upNext.time ? ` · ${upNext.time}` : ''}
        {upNext.location ? ` · ${upNext.location}` : ''}
      </>
    );
  } else if (holiday) {
    briefing = `Today is a holiday (${holiday}), so there are no lectures.`;
  } else if (scheduleKnown) {
    briefing = "You're done with classes for today. Check your study plan or plan tomorrow's commute.";
  } else {
    briefing = 'Plan your route to campus, check live disruptions and keep your study plan on track.';
  }

  return (
    <div className="rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#800020] via-[#5c0017] to-[#38000e] dark:from-[#561a29] dark:via-[#371520] dark:to-[#1e1917] text-white p-6 sm:p-9 shadow-2xl shadow-[#800020]/20 dark:shadow-black/30 border border-white/10 dark:border-slate-800">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute right-24 -bottom-32 w-72 h-72 rounded-full bg-sky-400/20 blur-3xl" />

      <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0 max-w-2xl space-y-4">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-white/90">
            <span className="uppercase tracking-[0.14em]">Smart Student Companion</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              {dateLabel}
            </span>
          </p>
          <h1 className="text-3xl sm:text-4xl xl:text-5xl font-display font-bold tracking-tight text-white leading-[1.1]">
            Get to college on time, across Mumbai and Navi&nbsp;Mumbai
          </h1>
          <p className="text-base sm:text-lg font-semibold text-white">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </p>
          <p className="text-sm sm:text-base text-blue-50 dark:text-slate-200 leading-relaxed max-w-xl">{briefing}</p>
          {leave && (
            <p className={`rounded-2xl border px-4 py-3 text-sm sm:text-base max-w-xl ${leave.late ? 'bg-amber-200 border-amber-300 text-amber-950' : 'bg-white/10 border-white/25 text-white'}`}>
              <strong className="block text-lg sm:text-xl font-display">{leave.late ? 'Leave now' : `Leave home by ${leave.leaveAt}`}</strong>
              {leave.title} starts at {leave.classAt}. The trip takes about {leave.travelMinutes} min.
            </p>
          )}
          <div className="pt-1 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate?.('planner')}
              className="btn-sheen inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-2xl bg-[#f7f5f0] text-[#800020] font-extrabold text-sm shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#800020] dark:focus-visible:ring-offset-slate-900"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Plan today&apos;s commute</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('academics')}
              className="hover-lift hidden sm:inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#800020] dark:focus-visible:ring-offset-slate-900"
            >
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Open Academics</span>
            </button>
          </div>
        </div>

        <TripCard trip={trip} planned={tripRoute} reportsCount={reportsCount} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

const TIMELINE_STYLES = {
  now: { dot: 'text-emerald-500', badge: 'In progress', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300' },
  next: { dot: 'text-blue-500', badge: 'Up next', badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300' },
  later: { dot: 'text-slate-300 dark:text-slate-600', badge: null },
  done: { dot: 'text-slate-300 dark:text-slate-600', badge: 'Done', badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

/** Vertical timeline: the current and next class are emphasised, finished ones recede. */
function ScheduleTimeline({ items }) {
  return (
    <ol className="list-none relative">
      {items.map((item, index) => {
        const style = TIMELINE_STYLES[item.status] || TIMELINE_STYLES.later;
        const emphasised = item.status === 'now' || item.status === 'next';
        const last = index === items.length - 1;
        return (
          <li key={item.id} className={`relative flex gap-3 ${last ? '' : 'pb-3'}`}>
            {!last && <span aria-hidden="true" className="absolute left-[9px] top-5 bottom-0 w-px bg-slate-200 dark:bg-white/15" />}
            <span className="relative mt-3.5 shrink-0">
              <span className={`live-dot ${style.dot}`} data-still={String(item.status !== 'now')} aria-hidden="true">
                <i />
              </span>
            </span>
            <div
              className={`flex-1 min-w-0 flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                emphasised
                  ? 'bg-blue-50/70 dark:bg-blue-500/10 border-blue-200 dark:border-blue-400/40'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-400">{item.time}</div>
                <div className={`font-semibold text-sm ${item.status === 'done' ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>{item.title}</div>
                {item.location && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{item.location}</span>
                  </div>
                )}
              </div>
              {style.badge && (
                <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${style.badgeClass}`}>{style.badge}</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * MainDashboardPage
 *
 * The student's "today" screen:
 * - A briefing that greets them and says what is next, plus a live commute pulse
 * - Academic and travel numbers that open the relevant screen
 * - Today's schedule as a now/next timeline, the study plan and goals
 *
 * Signed-in students see their own data; guests see labelled sample data.
 */
export default function MainDashboardPage({
  onNavigate,
  reportsCount = 0,
  onInstallApp,
  canInstall = false,
  isInstalled = false,
  onShare,
  trip,
  tripRoute,
}) {
  const handleInstall = () => {
    if (onInstallApp) {
      onInstallApp();
    } else {
      onNavigate?.('install');
    }
  };

  const handleShare = () => {
    if (onShare) {
      onShare();
    } else if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: 'Smart Student Companion',
        text: 'All-in-one student platform for Mumbai and Navi Mumbai academics, commute routes, and peer travel.',
        url: window.location.origin,
      }).catch(() => {});
    } else {
      onNavigate?.('install');
    }
  };
  const academic = useAsyncResource(loadAcademicSnapshot, {
    errorMessage: 'Unable to load your academic summary. Please check your connection and try again.',
  });
  const community = useAsyncResource(loadCommunitySnapshot, {
    errorMessage: 'Unable to load your goals and shared travel. Please check your connection and try again.',
  });

  useEffect(() => {
    academic.load();
    community.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep "in progress / up next" truthful while the page stays open
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const loadError = academic.loadError || community.loadError;
  const retryAll = () => {
    academic.load();
    community.load();
  };

  const courses = academic.data?.courses || [];
  const assignments = academic.data?.assignments || [];
  const schedule = academic.data?.events || [];
  // Guests see the sample plan; a student sees today from their Study Planner answers
  const plan = academic.data?.isSample ? academic.data.plan : null;
  const goals = community.data?.goals || [];
  const journeyCount = community.data?.journeyCount ?? 0;
  const isSample = Boolean(academic.data?.isSample || community.data?.isSample);

  // Journey time from home, for the "leave by" line on a class day
  const [travel, setTravel] = useState(null);
  const hasClasses = !isSample && schedule.length > 0;
  useEffect(() => {
    if (!hasClasses) return undefined;
    let isCurrent = true;
    commuteMinutes(readAuthSession()?.user)
      .then((minutes) => { if (isCurrent) setTravel(minutes); })
      .catch(() => {
        // Without a journey time the line is simply left out
      });
    return () => { isCurrent = false; };
  }, [hasClasses]);
  const leave = hasClasses ? leaveBy(schedule, travel, now) : null;

  const holiday = holidayOn(now, academic.data?.markers);
  const timeline = useMemo(() => annotateSchedule(schedule, now), [schedule, now]);
  const upNext = timeline.find((item) => item.status === 'now') || timeline.find((item) => item.status === 'next') || null;

  const pendingAssignments = assignments.filter(
    (assignment) => assignment.status !== 'completed' && assignment.status !== 'cancelled'
  );
  const nextDue = pendingAssignments[0];

  const academicLoading = academic.isLoading;
  const communityLoading = community.isLoading;
  const show = (loading, value) => (loading ? '—' : value);

  const firstName = (readAuthSession()?.user?.full_name || '').trim().split(/\s+/)[0];

  const planItems = plan?.items || [];
  const planDone = planItems.filter((task) => task.status === 'completed').length;
  const planPercent = Number.isFinite(plan?.targetCompletion) ? plan.targetCompletion : null;

  const answers = academic.data && !academic.data.isSample ? readPlanAnswers(readAuthSession()?.user?.id) : null;
  const todayStart = startOfDay(now);
  const studyDay = answers ? planForDate(answers, { events: academic.data.timetable, markers: academic.data.markers }, subjectsOf(courses), todayStart) : null;
  const blocks = studyDay ? studyDay.items.filter((item) => item.kind === 'study') : [];
  const ahead = blocks.filter((block) => block.end > minutesInto(now));
  const studyHours = studyDay
    ? [Math.floor(studyDay.studyMinutes / 60) && `${Math.floor(studyDay.studyMinutes / 60)}h`, studyDay.studyMinutes % 60 && `${studyDay.studyMinutes % 60}m`].filter(Boolean).join(' ') || '0h'
    : null;
  const clock = (minutes) => formatClockTime(todayStart.getTime() + minutes * 60000);

  return (
    <div className="max-w-[1650px] mx-auto px-4 sm:px-6 py-6 space-y-8 font-sans">
      <TodayHero
        firstName={firstName}
        now={now}
        upNext={upNext}
        leave={leave}
        holiday={holiday}
        scheduleKnown={!academicLoading && !isSample && schedule.length > 0}
        reportsCount={reportsCount}
        trip={trip}
        tripRoute={tripRoute}
        onNavigate={onNavigate}
      />

      {isSample && !academicLoading && (
        <SampleDataBanner onSignIn={() => onNavigate?.('account')} what="courses, plan, goals and journeys" />
      )}

      {loadError && (
        <Alert variant="warning" title="Some of your dashboard couldn't be loaded">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button type="button" size="sm" variant="secondary" onClick={retryAll}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* Overview quick stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          index={0}
          accent="blue"
          icon={GraduationCap}
          label="Enrolled Courses"
          value={show(academicLoading, courses.length)}
          caption="this semester"
          action="Manage courses & resources"
          onClick={() => onNavigate?.('academics')}
        />
        <StatCard
          index={1}
          accent="burgundy"
          icon={Clock}
          label="Assignments Due"
          value={show(academicLoading, pendingAssignments.length)}
          caption={nextDue ? `next: ${nextDue.dueDate}` : 'nothing pending'}
          action="View task deadlines"
          onClick={() => onNavigate?.('academics')}
        />
        <StatCard
          index={2}
          accent="emerald"
          icon={Zap}
          label="Study Plan"
          value={show(academicLoading, studyHours ?? (planPercent !== null ? planPercent : '—'))}
          suffix={planPercent !== null ? '%' : ''}
          ring={!academicLoading && planPercent !== null ? planPercent : undefined}
          caption={studyDay ? 'self-study today' : plan ? 'of this week done' : 'no plan yet'}
          action="Open Study Planner"
          onClick={() => onNavigate?.('studyplanner')}
        />
        <StatCard
          index={3}
          accent="sage"
          icon={Users}
          label="Shared Journeys"
          value={show(communityLoading, journeyCount)}
          caption={journeyCount === 1 ? 'active journey' : 'active journeys'}
          action="Join or coordinate journeys"
          onClick={() => onNavigate?.('journeys')}
        />
      </div>

      {/* Middle Grid: Today's Schedule & Commute */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel
          index={0}
          icon={Calendar}
          chipClass="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
          title="Today's Schedule & Lectures"
          action="Full Calendar"
          onAction={() => onNavigate?.('academics')}
          actionClass="text-blue-700 dark:text-blue-400"
        >
          {holiday && !academicLoading && (
            <p className="text-sm text-amber-900 dark:text-amber-200 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-4 py-3">
              <strong>Holiday: {holiday}.</strong> No lectures today.
            </p>
          )}
          {academicLoading ? (
            <RowSkeleton />
          ) : holiday && timeline.length === 0 ? null : timeline.length === 0 ? (
            <EmptyNote actionLabel="Add your timetable" onAction={() => onNavigate?.('academics')}>
              No classes or events scheduled for today. Scan or add your timetable and your day will show up here.
            </EmptyNote>
          ) : (
            <ScheduleTimeline items={timeline.slice(0, 4)} />
          )}
        </Panel>

        <Panel
          index={1}
          icon={Compass}
          chipClass="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
          title="Transit & Route Planner"
          action="Open Full Planner"
          onAction={() => onNavigate?.('planner')}
          actionClass="text-blue-700 dark:text-blue-400"
        >
          <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-slate-50 dark:from-slate-800 dark:to-slate-800/60 border border-blue-100 dark:border-slate-700/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                Live transit alerts
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                reportsCount > 0
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
              }`}>
                {reportsCount > 0
                  ? `${reportsCount} active ${reportsCount === 1 ? 'disruption' : 'disruptions'}`
                  : 'No disruptions reported'}
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {reportsCount > 0 ? 'Reported by students. Open Live Alerts for details.' : 'Nothing reported right now.'}
            </p>
            <div className="pt-1 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => onNavigate?.('planner')}
                className={`btn-sheen flex-1 py-2.5 px-4 min-h-[44px] rounded-xl bg-[#800020] hover:bg-[#68001a] text-white dark:bg-blue-600 dark:hover:bg-blue-500 font-bold text-xs shadow-sm active:scale-[0.98] transition-all ${FOCUS_RING}`}
              >
                Find the best route to college
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('alerts')}
                className={`py-2.5 px-4 min-h-[44px] rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/[0.09] text-slate-800 dark:text-slate-100 font-bold text-xs hover:border-[#800020] dark:hover:border-white/25 active:scale-[0.98] transition-all ${FOCUS_RING}`}
              >
                View alerts
              </button>
            </div>
          </div>
        </Panel>
      </div>

      {/* Bottom Grid: Study Plan & Active Student Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel
          index={2}
          icon={Zap}
          chipClass="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
          title="Study Plan & Focus Tasks"
          trailing={
            studyDay ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                {studyHours} today
              </span>
            ) : plan ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                {formatStatus(plan.status)} plan
              </span>
            ) : null
          }
          action={plan ? null : 'Open Study Planner'}
          onAction={() => onNavigate?.('studyplanner')}
          actionClass="text-emerald-700 dark:text-emerald-400"
        >
          {academicLoading ? (
            <RowSkeleton />
          ) : studyDay ? (
            ahead.length === 0 ? (
              <EmptyNote actionLabel="See today's plan" onAction={() => onNavigate?.('studyplanner')}>
                {blocks.length ? 'No more study blocks today.' : 'Your plan has no study time today.'}
              </EmptyNote>
            ) : (
              <ul className="space-y-3 list-none">
                {ahead.slice(0, 3).map((block, index) => (
                  <li
                    key={block.start}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{block.title}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        {clock(block.start)} – {clock(block.end)} • {block.detail}
                      </div>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                      {block.start <= minutesInto(now) ? 'Now' : index === 0 ? 'Next' : 'Later'}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : !plan || planItems.length === 0 ? (
            <EmptyNote actionLabel="Make a study plan" onAction={() => onNavigate?.('studyplanner')}>
              No study plan yet.
            </EmptyNote>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div
                  role="progressbar"
                  aria-label="Study tasks completed"
                  aria-valuemin={0}
                  aria-valuemax={planItems.length}
                  aria-valuenow={planDone}
                  className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                >
                  <div
                    className="bar-grow h-full rounded-full bg-gradient-to-r from-emerald-500 to-[#586953] dark:from-emerald-400 dark:to-gold"
                    style={{ width: `${(planDone / planItems.length) * 100}%` }}
                  />
                </div>
                <span className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                  {planDone}/{planItems.length} done
                </span>
              </div>
              <ul className="space-y-3 list-none">
                {planItems.slice(0, 3).map((task) => {
                  const completed = task.status === 'completed';
                  const StatusIcon = completed ? CheckCircle2 : Circle;
                  return (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StatusIcon
                          className={`w-4 h-4 shrink-0 ${completed ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className={`font-semibold text-sm text-slate-900 dark:text-slate-100 ${completed ? 'line-through decoration-slate-400' : ''}`}>
                            {task.title}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {[task.day, task.duration].filter(Boolean).join(' • ')}
                          </div>
                        </div>
                      </div>
                      <span className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold ${
                        completed
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>
                        {formatStatus(task.status)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Panel>

        <Panel
          index={3}
          icon={Target}
          chipClass="bg-[#800020]/10 dark:bg-blue-500/15 text-[#800020] dark:text-blue-300"
          title="Student Goals & Milestones"
          action="View All Goals"
          onAction={() => onNavigate?.('goals')}
          actionClass="text-[#800020] dark:text-blue-300"
        >
          {communityLoading ? (
            <RowSkeleton rows={2} />
          ) : goals.length === 0 ? (
            <EmptyNote actionLabel="Set a first goal" onAction={() => onNavigate?.('goals')}>
              No goals yet. Set your first milestone in Academics.
            </EmptyNote>
          ) : (
            <ul className="space-y-3 pt-1 list-none">
              {goals.slice(0, 2).map((goal) => (
                <li
                  key={goal.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-xs text-slate-900 dark:text-slate-100">{goal.title}</span>
                    <span className="text-xs font-bold text-[#800020] dark:text-blue-300 tabular-nums">{goal.progress}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Progress for ${goal.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={goal.progress}
                    className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                  >
                    <div
                      className="bar-grow h-full bg-gradient-to-r from-[#800020] to-[#586953] dark:from-blue-500 dark:to-gold rounded-full"
                      style={{ width: `${goal.progress}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 flex justify-between gap-3">
                    <span>{goal.category ? `Category: ${goal.category}` : formatStatus(goal.status)}</span>
                    <span>{goal.targetDate === 'No target date' ? goal.targetDate : `Target: ${goal.targetDate}`}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Install and Share - Last line on Dashboard */}
      <div className="pt-6 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <Download className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-bold text-slate-900 dark:text-white block sm:inline">Install Smart Student Companion</span>
            <span className="hidden sm:inline text-slate-400 dark:text-slate-500 mx-1.5">•</span>
            <span className="text-slate-500 dark:text-slate-400">Install to your home screen or share with classmates</span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleInstall}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#800020] hover:bg-[#68001a] text-white dark:bg-blue-600 dark:hover:bg-blue-500 font-semibold text-xs shadow-sm active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800020] dark:focus-visible:ring-blue-400"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isInstalled ? 'Installed App' : 'Install App'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 font-semibold text-xs active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
