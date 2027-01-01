import React, { useState } from 'react';
import { submitTripCheck } from '../services/api';

const nameOf = (station) => station?.name || station;

const number = (text) => (text.trim() === '' ? undefined : Math.round(Number(text)));

/**
 * Lets a student say what a public transport trip really cost and how long it
 * took, so wrong figures can be found. Only the stations travelled between are
 * sent, never the places typed in the planner.
 */
export default function TripCheck({ route }) {
  const [isOpen, setIsOpen] = useState(false);
  const [paid, setPaid] = useState('');
  const [took, setTook] = useState('');
  const [status, setStatus] = useState(null); // { type: 'sent' | 'error', text }
  const [isSending, setIsSending] = useState(false);

  const stations = route.transitStations || [];
  if (stations.length < 2) return null;

  const send = async (event) => {
    event.preventDefault();
    if (number(paid) === undefined && number(took) === undefined) {
      setStatus({ type: 'error', text: 'Enter the fare you paid or the time it took.' });
      return;
    }
    setIsSending(true);
    try {
      await submitTripCheck({
        trip: `${nameOf(stations[0])} → ${nameOf(stations[stations.length - 1])}: ${route.title}`.slice(0, 200),
        shownFare: Number.isFinite(route.fareRupees) ? Math.round(route.fareRupees) : undefined,
        paidFare: number(paid),
        shownMinutes: Number.isFinite(route.durationMinutes) ? Math.round(route.durationMinutes) : undefined,
        tookMinutes: number(took),
      });
      setStatus({ type: 'sent', text: 'Thanks. This helps correct the fares and times shown here.' });
    } catch (error) {
      setStatus({ type: 'error', text: error?.message || 'Could not send that. Try again.' });
    } finally {
      setIsSending(false);
    }
  };

  const input = 'mt-1 block w-28 min-h-[44px] rounded-lg border border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const button = 'min-h-[44px] rounded-lg px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

  return (
    <div className="border-t border-slate-200/80 dark:border-slate-800 pt-2">
      {status?.type !== 'sent' && (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className={`${button} -ml-3 text-blue-700 dark:text-blue-300 hover:underline`}
        >
          Took this trip? Check our fare and time
        </button>
      )}
      {isOpen && status?.type !== 'sent' && (
        <form onSubmit={send} noValidate className="mt-2 flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Fare you paid (₹)
            <input type="number" inputMode="numeric" min="0" max="5000" value={paid} onChange={(e) => setPaid(e.target.value)} className={input} />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Time it took (minutes)
            <input type="number" inputMode="numeric" min="1" max="600" value={took} onChange={(e) => setTook(e.target.value)} className={input} />
          </label>
          <button type="submit" disabled={isSending} className={`${button} bg-[#800020] text-white disabled:opacity-60`}>
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
      <p role="status" className={`text-xs ${status?.type === 'error' ? 'mt-1 text-rose-700 dark:text-rose-300' : 'text-slate-700 dark:text-slate-300'}`}>
        {status?.text}
      </p>
    </div>
  );
}
