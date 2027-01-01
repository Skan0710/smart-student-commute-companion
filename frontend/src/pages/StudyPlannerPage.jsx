import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen, CheckSquare, CheckCircle2, Coffee, Edit3, GraduationCap, Moon, Sparkles, Square, Sun, TrainFront, Utensils, CalendarClock,
} from 'lucide-react';
import useAsyncResource from '../hooks/useAsyncResource';
import { loadAcademicHub } from '../services/academics';
import { requestPlan } from '../services/planner';
import { readAuthSession } from '../utils/authSession';
import { formatClockTime } from '../utils/formatters';
import { readProfileExtras, writeProfileExtras } from '../utils/profileExtras';
import { tripFromProfile } from '../utils/profileTrip';
import { placeLabel } from '../utils/pinnedPlace';
import { addDays, minutesInto, readTimeframe, startOfDay } from '../utils/studySchedule';
import { examDate, planForDate, readPlanAnswers, subjectsOf } from '../utils/savedPlan';
import { ErrorState, ListSkeleton, SampleDataBanner } from '../components/ui';

const CARD_SURFACE =
  'bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm';
const INPUT =
  'w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none';
const LABEL = 'block text-sm font-bold text-slate-900 dark:text-slate-100';

const EMPTY_ANSWERS = { hasExam: null, timeframe: '', travelMinutes: '', studyHours: '', sleepHours: '7', excluded: [], version: 2 };

const KINDS = {
  routine: { icon: Sun, style: 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60' },
  meal: { icon: Utensils, style: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50' },
  travel: { icon: TrainFront, style: 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/50' },
  class: { icon: GraduationCap, style: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50' },
  event: { icon: CalendarClock, style: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50' },
  study: { icon: BookOpen, style: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' },
  break: { icon: Coffee, style: 'bg-transparent border-dashed border-slate-300 dark:border-slate-700' },
  free: { icon: Coffee, style: 'bg-transparent border-dashed border-slate-300 dark:border-slate-700' },
};

const clock = (date, minutes) => formatClockTime(date.getTime() + minutes * 60000);
const hoursText = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ') || '0 h';
};
const dayName = (date) => date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
const shortDay = (date) => date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });

/** "Th 7", for the day buttons on a phone. Sunday comes first, as Date.getDay() counts. */
const letterDay = (date) => `${['Su', 'M', 'T', 'W', 'Th', 'F', 'S'][date.getDay()]} ${date.getDate()}`;

export default function StudyPlannerPage({ onNavigate, onNotify }) {
  const [user] = useState(() => readAuthSession()?.user || null);
  // The saved answers are what make the plan: it is worked out afresh for each day
  const [saved, setSaved] = useState(() => readPlanAnswers(user?.id));
  const [answers, setAnswers] = useState(() => ({ ...EMPTY_ANSWERS, ...saved }));
  const [isEditing, setIsEditing] = useState(!saved);
  // A student coming back chooses between the plan they have and a new one
  const [isAsking, setIsAsking] = useState(Boolean(saved));
  const [dayOffset, setDayOffset] = useState(0);
  const [route, setRoute] = useState(null); // { minutes, origin, destination } from the route planner
  const askedRoute = useRef(false);
  const [isLooking, setIsLooking] = useState(false);

  const hub = useAsyncResource(loadAcademicHub, {
    errorMessage: 'Unable to load your courses and timetable. Please check your connection and try again.',
  });

  useEffect(() => {
    hub.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offer the route planner's journey time from the home station to college
  useEffect(() => {
    if (askedRoute.current || answers.travelMinutes !== '' || !readProfileExtras(user?.id).home_station) return;
    askedRoute.current = true;
    setIsLooking(true);
    const trip = tripFromProfile(user);
    requestPlan({
      ...trip,
      desiredArrivalTime: '09:00',
      preferredModes: ['train', 'metro', 'bus', 'auto', 'walk'],
      preference: 'balanced',
      walkingToleranceMinutes: 20,
      maxBudgetRupees: 100,
    }).then((result) => {
      const minutes = Math.round(result?.recommendation?.route?.durationMinutes);
      if (!(minutes > 0)) return;
      setRoute({ minutes, ...trip });
      setAnswers((previous) => (previous.travelMinutes === '' ? { ...previous, travelMinutes: String(minutes) } : previous));
    }).catch(() => {
      // The student types the time instead
    }).finally(() => setIsLooking(false));
  }, [answers.travelMinutes, user]);

  const data = hub.data;
  const courses = data?.courses || [];
  const subjects = subjectsOf(courses);
  const selected = subjects.filter((subject) => !answers.excluded.includes(subject.name));

  const [errors, setErrors] = useState({});
  const set = (changes) => {
    setAnswers((previous) => ({ ...previous, ...changes }));
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !(key in changes))));
  };
  const invalid = (key, id) => (errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {});
  const errorText = (key, id) => errors[key] && (
    <p id={`${id}-error`} role="alert" className="text-xs text-rose-700 dark:text-rose-400">{errors[key]}</p>
  );
  const toggle = (name) => set({
    excluded: answers.excluded.includes(name)
      ? answers.excluded.filter((other) => other !== name)
      : [...answers.excluded, name],
  });

  const complete = answers.hasExam !== null &&
    (answers.hasExam === 'no' || answers.timeframe.trim()) &&
    answers.travelMinutes !== '' && answers.sleepHours !== '' && selected.length > 0;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (data?.isSample) {
      onNotify?.('Sign in to make a study plan.', 'error');
      return;
    }
    const travel = Number(answers.travelMinutes);
    const sleep = Number(answers.sleepHours);
    const study = answers.studyHours === '' ? null : Number(answers.studyHours);
    const found = {};
    if (answers.hasExam === 'yes' && !readTimeframe(answers.timeframe)) {
      found.timeframe = 'Enter the time before your exam like “3 days”, “48 hours” or “1 week”.';
    }
    if (!(travel >= 0 && travel <= 240)) found.travelMinutes = 'Enter a travel time between 0 and 240 minutes.';
    if (!(sleep >= 3 && sleep <= 14)) found.sleepHours = 'Enter sleep hours between 3 and 14.';
    if (study !== null && !(study >= 0.5 && study <= 16)) found.studyHours = 'Enter study hours between 0.5 and 16, or leave it empty.';
    setErrors(found);
    const first = { timeframe: 'timeframe', travelMinutes: 'travel', sleepHours: 'sleep', studyHours: 'study' }[Object.keys(found)[0]];
    if (first) {
      document.getElementById(`planner-${first}`)?.focus();
    } else {
      const next = { ...answers, madeAt: Date.now() };
      writeProfileExtras(user?.id, { planner: next });
      setSaved(next);
      setAnswers(next);
      setDayOffset(0);
      setIsEditing(false);
    }
  };

  // Travel and sleep rarely change, so a new plan starts with them filled in
  const startNewPlan = () => {
    setAnswers({ ...EMPTY_ANSWERS, travelMinutes: saved.travelMinutes, sleepHours: saved.sleepHours });
    setIsAsking(false);
    setIsEditing(true);
  };

  const now = new Date();
  const date = addDays(startOfDay(now), dayOffset);
  const savedExam = saved && examDate(saved);
  const examIsOver = Boolean(savedExam) && startOfDay(savedExam) < startOfDay(now);
  const savedSubjects = saved ? subjects.filter((subject) => !saved.excluded.includes(subject.name)).length : 0;
  let plan = null;
  if (saved && data && !data.isSample) plan = planForDate(saved, data, subjects, date);
  const nowMinutes = dayOffset === 0 ? minutesInto(now) : -1;

  return (
    <div className="max-w-[1650px] mx-auto px-4 sm:px-6 py-6 space-y-6 font-sans">
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-6 rounded-3xl ${CARD_SURFACE}`}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Study Planner
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
            Your day from waking up to sleep: meals, travel, classes, self-study and breaks.
          </p>
        </div>
        {saved && !isEditing && !isAsking && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs shrink-0"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            Change answers
          </button>
        )}
      </div>

      {hub.isLoading && <ListSkeleton rows={4} label="Loading your courses and timetable" />}

      {hub.loadError && (
        <ErrorState
          headingLevel={2}
          title="Study planner unavailable"
          message={hub.loadError}
          onRetry={hub.load}
          retryLabel="Reload"
        />
      )}

      {data?.isSample && (
        <SampleDataBanner onSignIn={() => onNavigate?.('account')} what="courses and timetable" />
      )}

      {data && !data.isSample && isAsking && (
        <section aria-labelledby="planner-choice" className={`p-5 sm:p-8 rounded-3xl ${CARD_SURFACE} space-y-4 max-w-3xl mx-auto`}>
          <div className="space-y-1">
            <h2 id="planner-choice" className="text-lg font-extrabold text-slate-900 dark:text-white">
              Use your existing plan or make a new one?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your plan was made on {dayName(new Date(saved.madeAt))}: {savedSubjects} subject{savedSubjects === 1 ? '' : 's'},{' '}
              {savedExam ? `exam on ${dayName(savedExam)}` : 'no exam'}.
            </p>
            {examIsOver && (
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                That exam date has passed, so a new plan is a good idea.
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setIsAsking(false)}
              className="flex-1 min-h-[48px] px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-sm"
            >
              Use existing plan
            </button>
            <button
              type="button"
              onClick={startNewPlan}
              className="flex-1 min-h-[48px] px-6 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-extrabold text-sm"
            >
              Make a new plan
            </button>
          </div>
        </section>
      )}

      {data && isEditing && (
        <form onSubmit={handleSubmit} noValidate className={`p-5 sm:p-8 rounded-3xl ${CARD_SURFACE} space-y-5`}>
          <fieldset className="space-y-2">
            <legend className={`${LABEL} mb-2`}>1. Do you have an upcoming exam?</legend>
            <div className="flex flex-col sm:flex-row gap-3">
              {[['yes', 'Yes, I have an exam'], ['no', 'No exam (regular semester)']].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={answers.hasExam === value}
                  onClick={() => set({ hasExam: value })}
                  className={`flex-1 min-h-[44px] px-4 rounded-2xl text-sm font-bold border flex items-center justify-center gap-2 ${
                    answers.hasExam === value
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {answers.hasExam === 'yes' && (
            <div className="space-y-1.5">
              <label htmlFor="planner-timeframe" className={LABEL}>How long until your exam?</label>
              <input
                id="planner-timeframe"
                type="text"
                value={answers.timeframe}
                onChange={(e) => set({ timeframe: e.target.value })}
                placeholder="e.g. 3 days, 48 hours or 1 week"
                className={INPUT}
                {...invalid('timeframe', 'planner-timeframe')}
              />
              {errorText('timeframe', 'planner-timeframe')}
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-3">
            {[
              { id: 'travel', key: 'travelMinutes', label: '2. Travel to college (minutes, one way)', min: 0, max: 240, step: 5, placeholder: 'e.g. 45' },
              { id: 'sleep', key: 'sleepHours', label: '3. Sleep hours per night', min: 3, max: 14, step: 0.5, placeholder: 'e.g. 7' },
              { id: 'study', key: 'studyHours', label: '4. Self-study hours (optional)', min: 0.5, max: 16, step: 0.5, placeholder: 'Empty: planner decides' },
            ].map((field) => (
              <div key={field.id} className="space-y-1.5">
                <label htmlFor={`planner-${field.id}`} className={LABEL}>{field.label}</label>
                <input
                  id={`planner-${field.id}`}
                  type="number"
                  inputMode="decimal"
                  min={field.min}
                  max={field.max}
                  step="any"
                  value={answers[field.key]}
                  onChange={(e) => set({ [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  className={INPUT}
                  {...invalid(field.key, `planner-${field.id}`)}
                />
                {errorText(field.key, `planner-${field.id}`)}
                {field.id === 'travel' && isLooking && answers.travelMinutes === '' && (
                  <p role="status" className="text-xs text-slate-600 dark:text-slate-400">Looking up your journey time…</p>
                )}
                {field.id === 'travel' && route && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Route planner: about {route.minutes} min from {placeLabel(route.origin)} to {placeLabel(route.destination)}.
                  </p>
                )}
              </div>
            ))}
          </div>

          <fieldset className="space-y-2">
            <legend className={`${LABEL} mb-2`}>5. Which subjects should the plan cover?</legend>
            {subjects.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No subjects yet. Upload your timetable in Academics → Schedule, or add a course in Academics → Courses.
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => set({ excluded: selected.length === subjects.length ? subjects.map((s) => s.name) : [] })}
                  className="inline-flex min-h-[44px] items-center text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline"
                >
                  {selected.length === subjects.length ? 'Deselect all' : 'Select all'}
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {subjects.map((subject) => {
                    const checked = !answers.excluded.includes(subject.name);
                    const Box = checked ? CheckSquare : Square;
                    return (
                      <button
                        key={subject.name}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggle(subject.name)}
                        className={`p-3 min-h-[44px] rounded-2xl border text-left flex items-center gap-3 ${
                          checked
                            ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Box className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="font-bold text-sm block break-words">{subject.name}</span>
                          {subject.code && subject.code !== subject.name && (
                            <span className="text-[10px] font-mono">{subject.code}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </fieldset>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={!complete}
              className="flex-1 min-h-[48px] px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-sm disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Plan my day
            </button>
            {saved && (
              <button
                type="button"
                onClick={() => {
                  setAnswers({ ...EMPTY_ANSWERS, ...saved });
                  setIsEditing(false);
                }}
                className="min-h-[44px] px-4 rounded-2xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:underline"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {plan && !isEditing && !isAsking && (
        <section aria-labelledby="planner-result" className="space-y-4 max-w-3xl mx-auto">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="group" aria-label="Choose a day">
            {Array.from({ length: 7 }, (_, offset) => (
              <button
                key={offset}
                type="button"
                aria-pressed={dayOffset === offset}
                onClick={() => setDayOffset(offset)}
                className={`shrink-0 min-h-[44px] px-4 rounded-2xl text-xs font-bold border ${
                  dayOffset === offset
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : (
                  <>
                    <span className="sm:hidden" aria-hidden="true">{letterDay(addDays(startOfDay(now), offset))}</span>
                    <span className="sr-only sm:hidden">{dayName(addDays(startOfDay(now), offset))}</span>
                    <span className="hidden sm:inline">{shortDay(addDays(startOfDay(now), offset))}</span>
                  </>
                )}
              </button>
            ))}
          </div>

          <div className={`p-4 sm:p-5 rounded-2xl ${CARD_SURFACE} space-y-2`}>
            <h2 id="planner-result" className="text-lg font-extrabold text-slate-900 dark:text-white">{dayName(plan.date)}</h2>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Wake {clock(plan.date, plan.wake)} · Self-study {hoursText(plan.studyMinutes)} · Free {hoursText(plan.freeMinutes)} · Bed {clock(plan.date, plan.bed)}
            </p>
            {plan.totals.length > 0 && (
              <ul className="flex flex-wrap gap-2 list-none" aria-label="Study time for each subject">
                {plan.totals.map((total) => (
                  <li key={total.name} className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200">
                    {total.name}: {hoursText(total.minutes)}
                  </li>
                ))}
              </ul>
            )}
            {plan.studyMinutes < plan.wantedMinutes && (
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                Only {hoursText(plan.studyMinutes)} of {hoursText(plan.wantedMinutes)} fits {dayOffset === 0 ? 'in what is left of today' : 'on this day'}.
              </p>
            )}
            {plan.holiday && (
              <p className="text-sm text-amber-900 dark:text-amber-200 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-4 py-3">
                <strong>Holiday: {plan.holiday}.</strong> No lectures on this day.
              </p>
            )}

            {plan.warnings.map((warning) => (
              <p key={warning} className="text-sm font-medium text-amber-800 dark:text-amber-300">{warning}</p>
            ))}
          </div>

          <ol className="space-y-2 list-none">
            {plan.items.map((item) => {
              const { icon: Icon, style } = KINDS[item.kind];
              const isNow = item.title !== 'Earlier today' && item.start <= nowMinutes && nowMinutes < item.end;
              return (
                <li
                  key={`${item.start}-${item.title}`}
                  aria-current={isNow ? 'time' : undefined}
                  className={`flex gap-3 p-3 rounded-2xl border ${style} ${isNow ? 'ring-2 ring-blue-500' : ''}`}
                >
                  <div className="w-[5.5rem] shrink-0 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    <div>{clock(plan.date, item.start)}</div>
                    <div className="text-slate-600 dark:text-slate-400">{clock(plan.date, item.end)}</div>
                  </div>
                  <Icon className="w-4 h-4 mt-0.5 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                      {item.title}
                      {isNow && <span className="ml-2 text-xs text-blue-700 dark:text-blue-300">Now</span>}
                    </div>
                    {item.detail && <div className="text-xs text-slate-700 dark:text-slate-300">{item.detail}</div>}
                  </div>
                </li>
              );
            })}
            <li className={`flex gap-3 p-3 rounded-2xl border ${KINDS.routine.style}`}>
              <div className="w-[5.5rem] shrink-0 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                {clock(plan.date, plan.bed)}
              </div>
              <Moon className="w-4 h-4 mt-0.5 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Sleep</div>
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  {hoursText(plan.sleepTonight)}, up at {clock(plan.date, plan.nextWake)}
                </div>
              </div>
            </li>
          </ol>
        </section>
      )}
    </div>
  );
}
