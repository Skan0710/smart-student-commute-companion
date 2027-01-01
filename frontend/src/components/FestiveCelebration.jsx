import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PartyPopper, X } from 'lucide-react';
import { festivalOn } from '../utils/festivals';
import { dateKey } from '../utils/holidays';
import { runEffect } from '../utils/celebrationEffects';

const SEEN_KEY = 'celebration-seen';
const DISMISSED_KEY = 'celebration-dismissed';

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse; the celebration then simply repeats
  }
};

const prefersStillness = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A greeting on festive days, with a few seconds of animation the first time the
 * app is opened that day. Nothing moves for students who ask for reduced motion.
 */
export default function FestiveCelebration() {
  const [today, setToday] = useState(() => dateKey(new Date()));
  const [dismissed, setDismissed] = useState(() => read(DISMISSED_KEY));
  const [run, setRun] = useState(0);
  const canvasRef = useRef(null);
  const festival = festivalOn(new Date(`${today}T12:00:00`));
  const animates = Boolean(festival?.effect) && !prefersStillness();

  // An app left open over midnight still gets the new day's celebration
  useEffect(() => {
    const timer = setInterval(() => setToday(dateKey(new Date())), 30 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (animates && read(SEEN_KEY) !== today) setRun((n) => n + 1);
  }, [today, animates]);

  useEffect(() => {
    if (!run || !animates || !canvasRef.current) return undefined;
    return runEffect(canvasRef.current, festival.effect, festival.colors, () => {
      write(SEEN_KEY, today);
      setRun(0);
    });
    // Restarts only for a new run, not whenever the festival object is rebuilt
  }, [run, animates]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!festival || dismissed === today) return null;

  const dismiss = () => {
    write(DISMISSED_KEY, today);
    write(SEEN_KEY, today);
    setRun(0);
    setDismissed(today);
    // The button is gone, so focus goes to the page rather than back to the top
    requestAnimationFrame(() => document.getElementById('main-content')?.focus({ preventScroll: true }));
  };

  return (
    <>
      <div
        role="status"
        className="mb-4 flex flex-wrap items-center gap-x-3 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-gradient-to-r from-amber-50 via-rose-50 to-violet-50 dark:from-amber-950/40 dark:via-rose-950/40 dark:to-violet-950/40 px-4 py-2"
      >
        <PartyPopper className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <p className="flex-1 min-w-[9rem] text-sm font-bold text-slate-900 dark:text-slate-100">{festival.greeting}</p>
        <div className="ml-auto flex items-center gap-1">
          {animates && (
            <button
              type="button"
              onClick={() => setRun((n) => n + 1)}
              className="min-h-11 rounded-lg px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-white/70 dark:hover:bg-slate-900/60"
            >
              Celebrate
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Hide greeting"
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-900/60"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {run > 0 && animates && createPortal(
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-testid="celebration"
          className="pointer-events-none fixed inset-0 z-[2500] h-full w-full"
        />,
        document.body
      )}
    </>
  );
}
