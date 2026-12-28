import React, { useState } from 'react';
import { Target } from 'lucide-react';
import { createStudentGoal } from '../services/communityGoals';
import { formatStatus } from '../utils/formatters';
import { AddButton, ErrorState, ListSkeleton, EntityFormModal } from './ui';

const goalFields = [
  { name: 'title', label: 'Goal title', required: true, maxLength: 150, placeholder: 'e.g. Master graph theory problem sets' },
  { name: 'description', label: 'Description (optional)', type: 'textarea', rows: 2, maxLength: 2000 },
  {
    name: 'targetDate',
    label: 'Target date (optional)',
    type: 'date',
    validate: (value) => (value && new Date(`${value}T23:59:00`).getTime() < Date.now() ? 'Choose a date in the future.' : null),
  },
];

/**
 * GoalsPanel - Goals & Milestones, the card beside the day's schedule.
 *
 * @param {object} props.goalsRes - the loadGoals resource, owned by the page
 * @param {string} props.className - card surface, so it matches the schedule card
 */
export default function GoalsPanel({ goalsRes, onNotify, className = '' }) {
  const [isAdding, setIsAdding] = useState(false);
  const goals = goalsRes.data?.goals || [];
  const canAdd = Boolean(goalsRes.data) && !goalsRes.data.isSample;

  return (
    <section className={`p-6 rounded-3xl space-y-4 ${className}`} aria-label="Goals and milestones">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-[#800020] dark:text-blue-300" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Goals &amp; Milestones</span>
            {goalsRes.data && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300">
                {goals.length} goal{goals.length === 1 ? '' : 's'}
              </span>
            )}
          </h2>
        </div>
        {canAdd && <AddButton onClick={() => setIsAdding(true)}>Add goal</AddButton>}
      </div>

      {goalsRes.isLoading && <ListSkeleton rows={3} label="Loading your goals" />}

      {goalsRes.loadError && (
        <ErrorState
          headingLevel={3}
          title="Goals unavailable"
          message={goalsRes.loadError}
          onRetry={goalsRes.load}
          retryLabel="Reload"
        />
      )}

      {goalsRes.data && goals.length === 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-400 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 px-4 py-5">
          No goals yet. Set a grade target, a project or a habit, and track it here.
        </p>
      )}

      {goals.length > 0 && (
        <ul className="space-y-3 list-none">
          {goals.map((goal) => (
            <li key={goal.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{goal.title}</h3>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{goal.category || formatStatus(goal.status)}</div>
                  {goal.description && <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{goal.description}</p>}
                </div>
                <span className="shrink-0 px-3 py-1 rounded-xl text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300">
                  {goal.targetDate}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  role="progressbar"
                  aria-label={`Progress for ${goal.title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={goal.progress}
                  className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                >
                  <div
                    className="h-full bg-gradient-to-r from-[#800020] to-[#586953] dark:from-blue-500 dark:to-gold rounded-full transition-all duration-500"
                    style={{ width: `${goal.progress}%` }}
                  />
                </div>
                <span className="text-xs font-bold tabular-nums text-[#800020] dark:text-blue-300">{goal.progress}%</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <EntityFormModal
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        title="Create a goal"
        icon={<Target className="w-5 h-5 text-[#800020] dark:text-blue-300" />}
        fields={goalFields}
        submitLabel="Save goal"
        onSubmit={async (values) => {
          await createStudentGoal({
            title: values.title.trim(),
            description: values.description?.trim() || undefined,
            targetDate: values.targetDate ? new Date(`${values.targetDate}T23:59:00`).getTime() : null,
          });
          await goalsRes.load();
          onNotify?.('Goal saved.', 'success');
        }}
      />
    </section>
  );
}
