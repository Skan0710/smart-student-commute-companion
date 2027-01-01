import React, { useState } from 'react';
import { CalendarOff } from 'lucide-react';
import { createCalendarEvent, deleteCalendarEvent } from '../services/academics';
import { dayMarker, upcomingDaysOff } from '../utils/holidays';
import { AddButton, EntityFormModal } from './ui';

const formatDay = (date) => date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const formatRange = (from, to) => (from.getTime() === to.getTime() ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`);
const fromInput = (value) => new Date(`${value}T00:00`);

const breakFields = [
  { name: 'title', label: 'Name', required: true, maxLength: 150, placeholder: 'e.g. Study leave' },
  { name: 'from', label: 'First day', type: 'date', required: true, half: true },
  {
    name: 'to',
    label: 'Last day',
    type: 'date',
    required: true,
    half: true,
    validate: (value, values) => (values.from && value < values.from ? 'The last day is before the first.' : null),
  },
];

/**
 * DaysOffPanel - the coming holidays and breaks, when no lectures are shown.
 *
 * @param {Array} props.markers - the student's breaks and working holidays
 * @param {boolean} props.canEdit - false for guests
 * @param {Function} props.onChanged - reload after a change
 */
export default function DaysOffPanel({ markers, canEdit, onChanged, onNotify, className = '' }) {
  const [isAdding, setIsAdding] = useState(false);
  const daysOff = upcomingDaysOff(new Date(), markers);

  const run = async (change, message) => {
    try {
      await change();
      await onChanged();
      onNotify?.(message, 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Could not save that change.', 'error');
    }
  };
  const removeMarkers = (entry) => Promise.all(entry.markerIds.map(deleteCalendarEvent));

  const actionFor = (entry) => {
    if (entry.worked) {
      return { label: 'Mark as holiday', run: () => run(() => removeMarkers(entry), `${entry.name} is a holiday again.`) };
    }
    if (entry.kind === 'own') {
      return { label: 'Remove', run: () => run(() => removeMarkers(entry), `${entry.name} removed.`) };
    }
    return {
      label: 'We have classes',
      run: () => run(
        () => createCalendarEvent(dayMarker('classday', `Classes on ${entry.name}`, entry.from, entry.to)),
        `Your classes will show on ${formatRange(entry.from, entry.to)}.`
      ),
    };
  };

  return (
    <section className={`p-6 rounded-3xl space-y-4 ${className}`} aria-label="Holidays and breaks">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarOff className="w-5 h-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            Holidays &amp; breaks
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            No lectures are shown on these days. College dates differ, so change any that are wrong for yours.
          </p>
        </div>
        {canEdit && <AddButton onClick={() => setIsAdding(true)}>Add a break</AddButton>}
      </div>

      <ul className="space-y-2 list-none">
        {daysOff.map((entry) => {
          const action = actionFor(entry);
          return (
            <li key={`${entry.name}-${entry.from.getTime()}`} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{entry.name}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {formatRange(entry.from, entry.to)}
                  {entry.worked && ' · classes on'}
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={action.run}
                  aria-label={`${action.label}: ${entry.name}, ${formatRange(entry.from, entry.to)}`}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {action.label}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <EntityFormModal
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        title="Add a break"
        icon={<CalendarOff className="w-5 h-5 text-blue-700 dark:text-blue-400" />}
        description="Days your college has no classes, such as study leave or a vacation."
        fields={breakFields}
        submitLabel="Add break"
        onSubmit={async (values) => {
          await createCalendarEvent(dayMarker('holiday', values.title.trim(), fromInput(values.from), fromInput(values.to)));
          await onChanged();
          onNotify?.('Break added.', 'success');
        }}
      />
    </section>
  );
}
