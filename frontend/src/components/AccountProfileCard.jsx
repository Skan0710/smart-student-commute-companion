import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  GraduationCap,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Sun,
  Train,
  Trash2,
} from 'lucide-react';
import { Alert } from './ui';
import PasswordModal from './PasswordModal';
import { changePassword } from '../services/auth';
import { readThemePreference, writeThemePreference, applyTheme } from '../utils/uiPreferences';
import { readProfileExtras, writeProfileExtras } from '../utils/profileExtras';
import { updateUserProfile } from '../services/auth';

const TRANSIT_CORRIDORS = [
  'Western Railway (Churchgate - Dahanu)',
  'Central Railway (CSMT - Kalyan / Thane)',
  'Harbour Line (CSMT - Panvel)',
  'BEST Bus Route A-422 (Vikhroli - Erla)',
  'Metro Line 1 (Versova - Ghatkopar)',
  'Metro Line 2A & 7 (Andheri - Dahisar)',
  'Metro Line 3 (Aqua Line)',
];

const DEPARTMENTS = [
  'Computer Engineering',
  'Information Technology',
  'Artificial Intelligence & Data Science',
  'Computer Science & Engineering (DS)',
  'Electronics & Telecommunication',
  'Mechanical Engineering',
  'Applied Sciences & Humanities',
];

/** The editable sections. `local` fields are not stored by the server. */
const SECTIONS = [
  {
    id: 'about',
    title: 'About you',
    icon: GraduationCap,
    fields: [
      { key: 'full_name', label: 'Full name', required: true, autoComplete: 'name', inputId: 'edit-full-name' },
      { key: 'college_name', label: 'College', placeholder: 'e.g. DJ Sanghvi College of Engineering', inputId: 'edit-college' },
      { key: 'department', label: 'Department', options: DEPARTMENTS, local: true, inputId: 'edit-dept' },
      { key: 'student_id', label: 'Roll number / student ID', local: true, inputId: 'edit-roll' },
    ],
  },
  {
    id: 'commute',
    title: 'Your commute',
    icon: Train,
    fields: [
      { key: 'home_station', label: 'Home station', placeholder: 'e.g. Vikhroli, Dadar, Thane', local: true, inputId: 'edit-station' },
      { key: 'preferred_corridor', label: 'Usual corridor', options: TRANSIT_CORRIDORS, local: true, inputId: 'edit-corridor' },
      { key: 'max_walking_minutes', label: 'Longest walk', range: [5, 30, 5], unit: 'minutes', local: true, inputId: 'edit-walking' },
    ],
  },
];

const ALL_FIELDS = SECTIONS.flatMap((section) => section.fields.map((field) => ({ ...field, section: section.id })));

const THEMES = [
  { id: 'light', label: 'Light', icon: Sun, swatch: 'bg-[#f7f5f0]', bar: 'bg-[#800020]' },
  { id: 'dark', label: 'Dark', icon: Moon, swatch: 'bg-[#1e1b19]', bar: 'bg-[#d0607a]' },
  { id: 'system', label: 'Match device', icon: Monitor, swatch: 'bg-gradient-to-r from-[#f7f5f0] from-50% to-[#1e1b19] to-50%', bar: 'bg-slate-500' },
];

const card = 'bg-white dark:bg-slate-900 border border-[#d8d3c5] dark:border-white/[0.09] rounded-3xl p-5 sm:p-6 shadow-sm';

const control = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-50/50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

function readValues(user) {
  const extras = readProfileExtras(user?.id);
  const local = (key, fallback = '') => extras[key] ?? user?.[key] ?? fallback;
  return {
    full_name: user?.full_name || '',
    college_name: user?.college_name || '',
    department: local('department'),
    student_id: local('student_id', user?.roll_no ?? ''),
    preferred_corridor: local('preferred_corridor'),
    home_station: local('home_station'),
    max_walking_minutes: local('max_walking_minutes', null),
  };
}

/** How much of the profile is filled in, drawn as a ring. */
function CompletionRing({ done, total }) {
  const radius = 26;
  const length = 2 * Math.PI * radius;
  return (
    <span className="relative inline-flex w-16 h-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="6" stroke="rgba(255,255,255,0.2)" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          stroke="#ffffff"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - done / total)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="text-sm font-extrabold tabular-nums text-white">{Math.round((done / total) * 100)}%</span>
    </span>
  );
}

export default function AccountProfileCard({
  user,
  isRefreshingSession = false,
  lastVerifiedAt = null,
  refreshError = null,
  onRequestSignOut,
  onProfileUpdated,
  onPlanFromHome,
}) {
  const [values, setValues] = useState(() => readValues(user));
  const [photo, setPhoto] = useState(user?.profile_picture || user?.avatar_url || '');
  const [editing, setEditing] = useState(null); // { section, field }
  const [draft, setDraft] = useState({});
  const [selectedTheme, setSelectedTheme] = useState(() => readThemePreference());
  const [isSaving, setIsSaving] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState(null);
  const fileInputRef = useRef(null);
  const editButtons = useRef({});
  const lastSectionRef = useRef(null);
  const noticeTimer = useRef(null);

  useEffect(() => {
    setValues(readValues(user));
    setPhoto(user?.profile_picture || user?.avatar_url || '');
  }, [user]);

  // Keep keyboard focus with the student as a section opens and closes
  useEffect(() => {
    if (editing) {
      lastSectionRef.current = editing.section;
      const field = ALL_FIELDS.find((f) => f.key === editing.field);
      document.getElementById(field?.inputId)?.focus();
    } else if (lastSectionRef.current) {
      editButtons.current[lastSectionRef.current]?.focus();
      lastSectionRef.current = null;
    }
  }, [editing]);

  useEffect(() => {
    const syncTheme = () => setSelectedTheme(readThemePreference());
    window.addEventListener('app-theme-change', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('app-theme-change', syncTheme);
      window.removeEventListener('storage', syncTheme);
      clearTimeout(noticeTimer.current);
    };
  }, []);

  const announce = (message) => {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 4000);
  };

  const publish = (updatedUser) => {
    onProfileUpdated?.(updatedUser);
    window.dispatchEvent(new CustomEvent('auth-session-change', { detail: updatedUser }));
  };

  const displayName = values.full_name || user?.email || 'Student';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const missing = ALL_FIELDS.filter((field) => !values[field.key]);
  const total = ALL_FIELDS.length + 1; // plus the photo
  const done = total - missing.length - (photo ? 0 : 1);

  const startEditing = (section, field) => {
    setSaveError(null);
    setDraft({ ...values });
    setEditing({ section, field: field || SECTIONS.find((s) => s.id === section).fields[0].key });
  };

  const savePhoto = async (dataUrl) => {
    setSaveError(null);
    try {
      const updated = await updateUserProfile(user?.id, { ...user, profile_picture: dataUrl });
      setPhoto(dataUrl || '');
      publish(updated);
      announce(dataUrl ? 'Photo saved.' : 'Photo removed.');
    } catch (err) {
      setSaveError(err?.message || 'Could not save your photo. Please try again.');
    }
  };

  /** Shrink the chosen image to at most 280px before storing it. */
  const handlePhotoUpload = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSaveError('Image file is too large. Please select an image under 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 280 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        savePhoto(canvas.toDataURL('image/jpeg', 0.88));
      };
      image.onerror = () => setSaveError('That image could not be read. Please try another one.');
      image.src = loadEvent.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const fields = SECTIONS.find((s) => s.id === editing.section).fields;
    const clean = Object.fromEntries(
      fields.map(({ key }) => [key, typeof draft[key] === 'string' ? draft[key].trim() : draft[key]])
    );
    if (editing.section === 'about' && !clean.full_name) {
      setSaveError('Please enter your full name.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    const next = { ...values, ...clean };
    try {
      let updated = { ...user, ...next, college_name: next.college_name || undefined };
      // Only the name and college live on the server, so commute settings save even offline
      if (fields.some((field) => !field.local)) {
        updated = await updateUserProfile(user?.id, updated);
      }
      const extras = Object.fromEntries(fields.filter((f) => f.local).map((f) => [f.key, clean[f.key]]));
      if (!writeProfileExtras(user?.id, extras)) {
        throw new Error('This browser would not store your details. Check that site storage is allowed.');
      }
      setValues(next);
      publish({ ...updated, ...extras });
      setEditing(null);
      announce('Profile saved.');
    } catch (err) {
      setSaveError(err?.message || 'Could not update your profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const chooseTheme = (theme) => {
    setSelectedTheme(theme);
    writeThemePreference(theme);
    applyTheme(theme);
  };

  const renderControl = (field) => {
    if (field.options) {
      return (
        <select id={field.inputId} value={draft[field.key] || ''} onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })} className={control}>
          <option value="">Not added</option>
          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    }
    if (field.range) {
      const [min, max, step] = field.range;
      return (
        <div className="flex items-center gap-3">
          <input
            id={field.inputId}
            type="range"
            min={min}
            max={max}
            step={step}
            value={draft[field.key] || 15}
            onChange={(e) => setDraft({ ...draft, [field.key]: Number(e.target.value) })}
            aria-valuetext={draft[field.key] ? `${draft[field.key]} ${field.unit}` : 'Not added'}
            className="flex-1 accent-[#800020] dark:accent-blue-500"
          />
          <span className="w-24 text-right text-sm font-bold text-slate-900 dark:text-white">
            {draft[field.key] ? `${draft[field.key]} min` : 'Not added'}
          </span>
        </div>
      );
    }
    return (
      <input
        id={field.inputId}
        type="text"
        required={field.required}
        autoComplete={field.autoComplete || 'off'}
        maxLength={120}
        value={draft[field.key] || ''}
        onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })}
        placeholder={field.placeholder}
        className={control}
      />
    );
  };

  const renderSection = ({ id, title, icon: Icon, fields }) => {
    const isOpen = editing?.section === id;
    return (
      <div key={id} className={card}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            <Icon className="w-4 h-4 text-[#800020] dark:text-blue-400" aria-hidden="true" />
            {title}
          </h3>
          {!isOpen && (
            <button
              ref={(node) => { editButtons.current[id] = node; }}
              type="button"
              onClick={() => startEditing(id)}
              aria-label={`Edit ${title.toLowerCase()}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/[0.09] px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              Edit
            </button>
          )}
        </div>

        {isOpen ? (
          <form
            onSubmit={handleSave}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
            className="space-y-3 animate-fade-in"
          >
            {fields.map((field) => (
              <div key={field.key}>
                <label htmlFor={field.inputId} className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {field.label}{field.required ? ' *' : ''}
                </label>
                {renderControl(field)}
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-sm font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-[#800020] dark:bg-blue-600 text-white disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <Check className="w-4 h-4" aria-hidden="true" />
                {isSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <dl className="divide-y divide-slate-100 dark:divide-white/10">
            {fields.map((field) => (
              <div key={field.key} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-xs text-slate-600 dark:text-slate-400">{field.label}</dt>
                <dd className="text-sm font-semibold text-right text-slate-900 dark:text-white break-words min-w-0">
                  {values[field.key] ? (
                    field.unit ? `${values[field.key]} ${field.unit}` : values[field.key]
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEditing(id, field.key)}
                      aria-label={`Add ${field.label.toLowerCase()}`}
                      className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-400 dark:border-slate-500 px-2.5 py-1 text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      Add
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {id === 'commute' && !isOpen && values.home_station && onPlanFromHome && (
          <button
            type="button"
            onClick={() => onPlanFromHome(values.home_station)}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#800020]/30 dark:border-blue-500/40 bg-[#800020]/5 dark:bg-blue-500/10 py-2.5 text-sm font-bold text-[#800020] dark:text-blue-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Plan a trip from {values.home_station}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  return (
    <section aria-labelledby="account-profile-heading" className="space-y-5 animate-fade-in font-sans">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handlePhotoUpload}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Identity */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#800020] via-[#5c0017] to-[#38000e] dark:from-[#561a29] dark:via-[#371520] dark:to-[#1e1917] text-white p-5 sm:p-7 border border-white/10 shadow-xl">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="shrink-0 flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label={photo ? 'Change profile photo' : `${initials} Add profile photo`}
                className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-black/30 border border-white/25 flex items-center justify-center text-2xl font-black focus:outline-none focus-visible:ring-4 focus-visible:ring-white"
              >
                {photo ? (
                  <img src={photo} alt="" className="w-full h-full rounded-3xl object-cover" />
                ) : (
                  <span aria-hidden="true">{initials}</span>
                )}
                <span aria-hidden="true" className="absolute -right-1.5 -bottom-1.5 w-8 h-8 rounded-full bg-white text-[#800020] dark:text-blue-400 shadow-lg flex items-center justify-center transition-transform group-hover:scale-110">
                  <Camera className="w-4 h-4" />
                </span>
              </button>
              {photo && (
                <button
                  type="button"
                  onClick={() => savePhoto(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 hover:text-white underline-offset-2 hover:underline rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  Remove photo
                </button>
              )}
            </div>

            <div className="min-w-0">
              <h2 id="account-profile-heading" className="text-2xl sm:text-3xl font-black tracking-tight text-white break-words">
                {displayName}
              </h2>
              <p className="text-sm text-white/95 mt-1 break-words">{values.college_name || 'College not added'}</p>
              <p className="text-xs text-white/85 mt-0.5 break-words [overflow-wrap:anywhere]">
                {user?.email ? <>{user.email.split('@')[0]}<wbr />@{user.email.split('@')[1]}</> : 'Email not added'}
              </p>
              {(values.department || values.student_id) && (
                <p className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  {values.department && <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5">{values.department}</span>}
                  {values.student_id && <span className="rounded-full bg-black/30 border border-white/20 px-2.5 py-0.5 font-mono">ID: {values.student_id}</span>}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl bg-white/10 border border-white/20 p-4 lg:w-80 shrink-0">
            <CompletionRing done={done} total={total} />
            <div className="min-w-0">
              <p className="text-sm font-bold">
                {done === total ? 'Profile complete' : `${done} of ${total} details added`}
              </p>
              {done < total && (
                <button
                  type="button"
                  onClick={() => (missing.length ? startEditing(missing[0].section, missing[0].key) : fileInputRef.current?.click())}
                  className="mt-1 min-h-6 text-left text-xs font-bold text-white underline underline-offset-4 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Next: add your {missing.length ? missing[0].label.toLowerCase() : 'photo'}
                  <ArrowRight className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {notice && (
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 px-4 py-1.5 text-sm font-bold animate-fade-in">
            <Check className="w-4 h-4" aria-hidden="true" />
            {notice}
          </p>
        )}
      </div>

      {saveError && <Alert variant="error" title="Profile not saved">{saveError}</Alert>}

      {refreshError && (
        <Alert variant="warning" title="Could not refresh your profile">
          {refreshError} Showing the account details saved on this device.
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {SECTIONS.map(renderSection)}
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400 px-1">
        Your name, college and photo are saved to your account. Department, roll number and commute details stay on this device.
      </p>

      {/* Appearance */}
      <fieldset className={card}>
        <legend className="sr-only">Appearance</legend>
        <p aria-hidden="true" className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white mb-3">
          <Palette className="w-4 h-4 text-[#800020] dark:text-blue-400" />
          Appearance
        </p>
        <div className="grid grid-cols-3 gap-3">
          {THEMES.map(({ id, label, icon: Icon, swatch, bar }) => {
            const active = selectedTheme === id;
            return (
              <label
                key={id}
                className={`cursor-pointer rounded-2xl border-2 p-2 transition-all has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-blue-500 ${
                  active ? 'border-[#800020] dark:border-blue-400' : 'border-slate-200 dark:border-white/15 hover:border-slate-400'
                }`}
              >
                <input type="radio" name="app-theme" value={id} checked={active} onChange={() => chooseTheme(id)} className="sr-only" />
                <span aria-hidden="true" className={`block h-16 sm:h-20 rounded-xl border border-slate-300 dark:border-white/15 p-2 ${swatch}`}>
                  <span className={`block h-2 w-1/2 rounded-full ${bar}`} />
                  <span className="mt-2 block h-2 w-3/4 rounded-full bg-slate-400/60" />
                  <span className="mt-2 block h-2 w-2/3 rounded-full bg-slate-400/40" />
                </span>
                <span className="mt-2 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Icon className="hidden sm:block w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Session */}
      <div className={`${card} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          {isRefreshingSession
            ? 'Checking your session…'
            : lastVerifiedAt
              ? `Signed in on this device. Last checked ${new Date(lastVerifiedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`
              : 'Signed in on this device.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => setIsPasswordOpen(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Change password
          </button>
        {onRequestSignOut && (
          <button
            type="button"
            onClick={onRequestSignOut}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 dark:border-rose-800 px-4 py-2 text-sm font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        )}
        </div>
      </div>
      <PasswordModal
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
        onSubmit={async ({ current, next }) => {
          await changePassword(current, next);
          announce('Password changed.');
        }}
      />
    </section>
  );
}
