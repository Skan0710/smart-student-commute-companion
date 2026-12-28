import React, { useState } from 'react';
import { Target, Plus, TrendingUp } from 'lucide-react';
import { createStudentGoal } from '../services/communityGoals';
import { formatStatus } from '../utils/formatters';
import { EmptyState, ErrorState, ListSkeleton, SampleDataBanner, EntityFormModal } from './ui';

const CARD_SURFACE =
  'bg-white dark:bg-slate-900 border border-[#d8d3c5] dark:border-white/[0.09] shadow-[0_1px_3px_rgba(31,36,33,0.06),0_12px_32px_-14px_rgba(31,36,33,0.12)] dark:shadow-none';

function AddGoalButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#800020] hover:bg-[#66001a] dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#800020] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950"
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}

/**
 * GoalsPanel - Goals & Milestones, shown in the Academics hub.
 *
 * @param {object} props.goalsRes - the loadGoals resource, owned by the page so its tab can show the count
 */
export default function GoalsPanel({ goalsRes, onNavigate, onNotify }) {
  const [isAdding, setIsAdding] = useState(false);
  const goals = goalsRes.data?.goals || [];
  const isSampleGoals = Boolean(goalsRes.data?.isSample);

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

  return (
    <>
      {goalsRes.isLoading && <ListSkeleton rows={3} label="Loading your goals" />}

      {goalsRes.loadError && (
        <ErrorState
          headingLevel={2}
          title="Goals unavailable"
          message={goalsRes.loadError}
          onRetry={goalsRes.load}
          retryLabel="Reload"
        />
      )}

      {goalsRes.data && (
        <>
          {isSampleGoals && (
            <SampleDataBanner onSignIn={() => onNavigate?.('account')} what="goals and milestones" />
          )}

          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#800020] dark:text-blue-300" aria-hidden="true" />
              <span>Active milestones &amp; goals</span>
            </h2>
            {!isSampleGoals && <AddGoalButton onClick={() => setIsAdding(true)}>Add goal</AddGoalButton>}
          </div>

          {goals.length === 0 ? (
            <EmptyState
              headingLevel={3}
              icon={<Target className="w-6 h-6" aria-hidden="true" />}
              title="No goals yet"
              description="Set a goal — a grade target, a project, a habit — and track your progress toward it."
              action={<AddGoalButton onClick={() => setIsAdding(true)}>Add your first goal</AddGoalButton>}
            />
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 list-none">
              {goals.map((goal) => (
                <li
                  key={goal.id}
                  className={`p-6 rounded-3xl ${CARD_SURFACE} space-y-4 hover:border-[#800020] dark:hover:border-blue-400 transition-all flex flex-col justify-between`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#800020]/10 dark:bg-blue-500/15 text-[#800020] dark:text-blue-300">
                        {goal.category || formatStatus(goal.status)}
                      </span>
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{goal.targetDate}</span>
                    </div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">{goal.title}</h3>
                    {goal.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{goal.description}</p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-400">Progress</span>
                      <span className="text-[#800020] dark:text-blue-300 tabular-nums font-bold">{goal.progress}%</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`Progress for ${goal.title}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={goal.progress}
                      className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                    >
                      <div
                        className="h-full bg-gradient-to-r from-[#800020] to-[#586953] dark:from-blue-500 dark:to-gold rounded-full transition-all duration-500"
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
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
    </>
  );
}
