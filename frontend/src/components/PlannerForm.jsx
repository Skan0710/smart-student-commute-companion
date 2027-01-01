import React, { useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Bus,
  Car,
  Check,
  ChevronDown,
  CloudRain,
  Footprints,
  Gauge,
  GraduationCap,
  IndianRupee,
  MapPinned,
  Minus,
  Plus,
  Scale,
  Sliders,
  Sparkles,
  Train,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  validateForm,
  validateRequired,
  validateText,
  validateNumber,
  focusFirstInvalid,
} from '../utils/validation';
import PlaceField from './PlaceField';

/** Field → DOM id map so the first invalid control receives focus. */
const FIELD_IDS = {
  origin: 'planner-origin',
  destination: 'planner-destination',
  maxBudgetRupees: 'planner-budget',
};

const COLLEGE_PRESETS = [
  { label: 'IIT Bombay', value: 'IIT Bombay Powai' },
  { label: 'VJTI', value: 'VJTI Matunga' },
  { label: 'NMIMS / Mithibai', value: 'NMIMS Vile Parle' },
  { label: 'HR / KC', value: 'HR College Churchgate' },
  { label: 'SPIT / Bhavan’s', value: 'SPIT Bhavans Andheri' },
  { label: 'Ruia / Podar', value: 'Ruia College Matunga' },
  { label: 'St. Xavier’s', value: "St. Xavier's College Fort" },
  { label: 'RAIT Nerul', value: 'RAIT' },
  { label: 'FCRIT Vashi', value: 'FCRIT' },
  { label: 'Pillai Panvel', value: 'Pillai College' },
];

const ORIGIN_PRESETS = [
  'Andheri East', 'Borivali West', 'Dadar', 'Bandra', 'Ghatkopar', 'Thane West', 'Vile Parle East', 'Kandivali East',
  'Vashi', 'Nerul', 'Kharghar', 'Airoli', 'Panvel',
].map((area) => ({ label: area, value: area }));

const PRIORITIES = [
  { id: 'balanced', label: 'Balanced', icon: Scale },
  { id: 'fastest', label: 'Fastest', icon: Gauge },
  { id: 'cheapest', label: 'Cheapest', icon: Wallet },
  { id: 'rain-safe', label: 'Rain-safe', icon: CloudRain },
];

const MODES = [
  { id: 'train', label: 'Train', icon: Train },
  { id: 'metro', label: 'Metro', icon: Zap },
  { id: 'bus', label: 'Bus', icon: Bus },
  { id: 'auto', label: 'Auto/Cab', icon: Car },
  { id: 'walk', label: 'Walk', icon: Footprints },
];

const BUDGET_PRESETS = [25, 50, 100, 200, 350, 500];

/** Move an "HH:MM" time by some minutes, wrapping around midnight. */
function shiftTime(value, minutes) {
  const match = /^(\d{2}):(\d{2})$/.exec(value || '');
  const base = match ? Number(match[1]) * 60 + Number(match[2]) : 9 * 60;
  const total = (base + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const inputClass = (invalid) =>
  `w-full min-w-0 bg-transparent border rounded-xl px-3.5 py-2.5 text-base font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors ${
    invalid
      ? 'border-rose-500 focus:ring-rose-500/30'
      : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30 focus:border-blue-500'
  }`;

const pill = (active) =>
  `inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
    active
      ? 'bg-[#800020] border-[#800020] text-white dark:bg-blue-600 dark:border-blue-400'
      : 'bg-white dark:bg-transparent border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
  }`;

export default function PlannerForm({
  formData,
  setFormData,
  onPlan,
  isLoading,
  onSaveCommute,
  isCommuteSaved = false,
  pickMode = null,
  onTogglePick,
  mapSlot = null,
}) {
  const [errors, setErrors] = useState({});
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // Which end of the trip the suggestion chips fill in
  const [activeField, setActiveField] = useState('origin');

  const clearError = (field) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: null } : prev));
  };

  const setField = (field, value) => {
    setFormData({ ...formData, [field]: value });
    clearError(field);
  };

  /** Shared client-side validation used by both planning and saving. */
  const validatePlanner = () => {
    const { isValid, errors: validationErrors } = validateForm(formData, {
      origin: [
        (v) => validateRequired(v) && 'Enter where you’re starting from.',
        (v) => validateText(v, { minLength: 2, maxLength: 120, label: 'Your starting point' }),
      ],
      destination: [
        (v) => validateRequired(v) && 'Enter where you’re going.',
        (v) => validateText(v, { minLength: 2, maxLength: 120, label: 'Your destination' }),
      ],
      maxBudgetRupees: [
        (v) => validateNumber(v, { min: 5, max: 1500, label: 'Max budget' }),
      ],
    });

    setErrors(isValid ? {} : validationErrors);
    if (!isValid) {
      if (validationErrors.maxBudgetRupees) setIsFiltersOpen(true);
      focusFirstInvalid(validationErrors, FIELD_IDS);
    }
    return isValid;
  };

  const toggleMode = (mode) => {
    const current = formData.preferredModes;
    if (!current.includes(mode)) {
      setFormData({ ...formData, preferredModes: [...current, mode] });
    } else if (current.length > 1) {
      setFormData({ ...formData, preferredModes: current.filter((m) => m !== mode) });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isLoading && validatePlanner()) onPlan();
  };

  const handleSaveCommute = () => {
    if (!isCommuteSaved && !isLoading && validatePlanner()) onSaveCommute?.();
  };

  const swapEnds = () => {
    setFormData({ ...formData, origin: formData.destination, destination: formData.origin });
    setErrors({});
  };

  const suggestions = activeField === 'origin' ? ORIGIN_PRESETS : COLLEGE_PRESETS;

  const renderPlace = (field, label, placeholder) => (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label htmlFor={`planner-${field}`} className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          {label}
        </label>
        {onTogglePick && (
          <button
            type="button"
            onClick={() => onTogglePick(field)}
            aria-pressed={pickMode === field}
            aria-label={`${pickMode === field ? 'Picking…' : 'Pick on map'}: ${field === 'origin' ? 'starting area' : 'college area'}`}
            className={`inline-flex min-h-6 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              pickMode === field
                ? 'bg-blue-600 text-white'
                : 'text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/50'
            }`}
          >
            <MapPinned className="w-3 h-3" aria-hidden="true" />
            {pickMode === field ? 'Picking…' : 'Pick on map'}
          </button>
        )}
      </div>
      <PlaceField
        id={`planner-${field}`}
        required
        aria-required="true"
        aria-invalid={errors[field] ? 'true' : 'false'}
        aria-describedby={errors[field] ? `planner-${field}-error` : undefined}
        value={formData[field]}
        onFocus={() => setActiveField(field)}
        onChange={(value) => setField(field, value)}
        placeholder={placeholder}
        className={inputClass(errors[field])}
      />
      {errors[field] && (
        <p id={`planner-${field}-error`} className="mt-1 text-xs text-rose-700 dark:text-rose-400" role="alert">
          {errors[field]}
        </p>
      )}
    </div>
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#d8d3c5] dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm font-sans">
      <h2 className="sr-only">Student Commute Planner</h2>

      <form id="planner-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* From → To */}
        <div className="flex items-stretch gap-2.5">
          <div aria-hidden="true" className="flex flex-col items-center pt-8 pb-3">
            <span className="w-3 h-3 rounded-full border-[3px] border-emerald-600 dark:border-emerald-400" />
            <span className="flex-1 my-1 border-l-2 border-dashed border-slate-300 dark:border-slate-700" />
            <GraduationCap className="w-4 h-4 text-[#800020] dark:text-blue-400" />
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            {renderPlace('origin', 'From', 'Society, area or station')}
            {renderPlace('destination', 'To', 'College')}
          </div>

          <button
            type="button"
            onClick={swapEnds}
            aria-label="Swap starting area and destination"
            title="Swap"
            className="self-center shrink-0 w-10 h-10 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:rotate-180 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div role="group" aria-label={activeField === 'origin' ? 'Popular starting areas' : 'Popular colleges'}>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mb-1.5" aria-hidden="true">
            {activeField === 'origin' ? 'Popular starting areas' : 'Popular colleges'}
          </p>
          <div className="flex gap-1.5 overflow-x-auto p-1 -m-1 sm:flex-wrap sm:overflow-visible">
            {suggestions.map(({ label, value }) => (
              <button
                key={value}
                type="button"
                onClick={() => setField(activeField, value)}
                aria-pressed={formData[activeField] === value}
                className={`shrink-0 whitespace-nowrap ${pill(formData[activeField] === value)}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {mapSlot}

        {/* Arrival time */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <label htmlFor="planner-arrival-time" className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Arrive by
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, desiredArrivalTime: shiftTime(formData.desiredArrivalTime, -15) })}
              aria-label="Arrive 15 minutes earlier"
              className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
            <input
              id="planner-arrival-time"
              type="time"
              value={formData.desiredArrivalTime}
              onChange={(e) => setFormData({ ...formData, desiredArrivalTime: e.target.value })}
              className="bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-base font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => setFormData({ ...formData, desiredArrivalTime: shiftTime(formData.desiredArrivalTime, 15) })}
              aria-label="Arrive 15 minutes later"
              className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Priority: native radios, so arrow keys work */}
        <fieldset>
          <legend className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Route priority</legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-2xl bg-slate-100 dark:bg-slate-900 p-1">
            {PRIORITIES.map(({ id, label, icon: Icon }) => {
              const active = formData.preference === id;
              return (
                <label
                  key={id}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-500 ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="planner-preference"
                    value={id}
                    checked={active}
                    onChange={() => setFormData({ ...formData, preference: id })}
                    className="sr-only"
                  />
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Modes */}
        <div role="group" aria-label="Allowed transportation modes">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5" aria-hidden="true">Travel by</p>
          <div className="flex flex-wrap gap-1.5">
            {MODES.map(({ id, label, icon: Icon }) => {
              const active = formData.preferredModes.includes(id);
              return (
                <button key={id} type="button" onClick={() => toggleMode(id)} aria-pressed={active} className={pill(active)}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Budget and walking */}
        <div>
          <button
            type="button"
            onClick={() => setIsFiltersOpen((prev) => !prev)}
            aria-expanded={isFiltersOpen}
            className="w-full flex items-center justify-between gap-3 rounded-xl px-1 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
              Budget and walking
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-400">
              ₹{formData.maxBudgetRupees || 0} max · {formData.walkingToleranceMinutes} min walk
              <ChevronDown className={`w-4 h-4 transition-transform ${isFiltersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </span>
          </button>

          {isFiltersOpen && (
            <div className="mt-2 grid gap-4 sm:grid-cols-2 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 animate-fade-in">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  <span className="flex items-center gap-1.5">
                    <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
                    Max walking
                  </span>
                  <span className="font-bold">{formData.walkingToleranceMinutes} mins</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="30"
                  step="5"
                  value={formData.walkingToleranceMinutes}
                  onChange={(e) => setFormData({ ...formData, walkingToleranceMinutes: parseInt(e.target.value, 10) })}
                  aria-label={`Maximum walking tolerance: ${formData.walkingToleranceMinutes} minutes`}
                  className="w-full accent-[#800020] dark:accent-blue-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  <label htmlFor="planner-budget" className="flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
                    Max budget
                  </label>
                  <input
                    id="planner-budget"
                    type="number"
                    min="5"
                    max="1500"
                    step="5"
                    aria-invalid={errors.maxBudgetRupees ? 'true' : 'false'}
                    aria-describedby={errors.maxBudgetRupees ? 'planner-budget-error' : undefined}
                    value={formData.maxBudgetRupees}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setField('maxBudgetRupees', Number.isNaN(val) ? 0 : val);
                    }}
                    className="w-20 bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 text-right font-bold"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {BUDGET_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setField('maxBudgetRupees', preset)}
                      aria-pressed={formData.maxBudgetRupees === preset}
                      className={pill(formData.maxBudgetRupees === preset)}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>
                {errors.maxBudgetRupees && (
                  <p id="planner-budget-error" className="mt-1 text-xs text-rose-700 dark:text-rose-400" role="alert">
                    {errors.maxBudgetRupees}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="submit"
            aria-disabled={isLoading}
            aria-busy={isLoading}
            className="btn-sheen flex-1 min-h-[48px] rounded-2xl font-bold text-base bg-[#800020] hover:bg-[#66001a] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-lg shadow-[#800020]/20 dark:shadow-black/30 flex items-center justify-center gap-2 active:scale-[0.98] aria-disabled:opacity-60 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                Finding routes…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Plan My Commute
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleSaveCommute}
            aria-disabled={isCommuteSaved || isLoading}
            title={isCommuteSaved ? 'This commute is already in My Commutes' : 'Save this setup to My Commutes on this device'}
            className="shrink-0 min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 aria-disabled:cursor-default inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {isCommuteSaved ? (
              <>
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                Saved
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" aria-hidden="true" />
                Save
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
