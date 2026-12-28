import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, FileText, Folder, Users, X } from 'lucide-react';
import { Modal } from './ui';
import { parseLinks, resourceTypeFor, toImportRows } from '../utils/teamsImport';
import { SCOPES, isMicrosoftConfigured, listFolder, listTeams, loadMicrosoftClient, signInForToken } from '../services/microsoftGraph';

// Signing in needs a Microsoft app id; pasting links works without one
const SOURCES = [
  ...(isMicrosoftConfigured ? [{ id: 'teams', label: 'Class teams' }, { id: 'onedrive', label: 'My OneDrive' }] : []),
  { id: 'links', label: 'Paste links' },
];

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
const PRIMARY = `inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold aria-disabled:opacity-60 ${FOCUS}`;
const SECONDARY = `inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ${FOCUS}`;
const FIELD = `w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white ${FOCUS}`;
const NOTE = 'text-xs text-slate-600 dark:text-slate-400';
const ROW = `w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl text-left text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ${FOCUS}`;
const ERROR = 'text-sm text-rose-700 dark:text-rose-300';

function describeError(err, source) {
  if (err?.errorCode === 'popup_window_error' || err?.errorCode === 'empty_window_error') {
    return 'Your browser blocked the Microsoft sign-in window. Allow pop-ups for this site and try again.';
  }
  const approval = source === 'teams'
    ? ' If Microsoft said “Need admin approval”, your college’s IT team has to approve this app first. Until then, paste links instead.'
    : '';
  if (err?.errorCode === 'user_cancelled' || err?.errorCode === 'timed_out') return `Sign-in didn’t finish. Try again.${approval}`;
  if (err?.status === 403) return `Microsoft didn’t allow access to these files.${approval}`;
  return `Couldn’t get your files from Microsoft. Try again.${approval}`;
}

function PasteLinks({ onFound }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  // A list copied from a Teams post or a web page may show only file names, with the links hidden behind them
  const keepLinks = (event) => {
    const html = event.clipboardData.getData('text/html');
    if (!html) return;
    const plain = event.clipboardData.getData('text/plain');
    const anchors = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href^="http"]')];
    if (anchors.every((anchor) => plain.includes(anchor.getAttribute('href')))) return;
    event.preventDefault();
    const lines = anchors.map((anchor) => {
      const name = anchor.textContent.replace(/\s+/g, ' ').trim();
      const url = anchor.getAttribute('href');
      return name && !/^https?:/i.test(name) ? `${name} - ${url}` : url;
    });
    setText((current) => [current.trim(), ...lines].filter(Boolean).join('\n'));
  };

  const find = () => {
    const items = parseLinks(text);
    setError(items.length ? '' : 'No links found. In Teams, choose ⋯ then “Copy link” on a file, and paste it here.');
    if (items.length) onFound(items);
  };

  return (
    <div className="space-y-3">
      <label htmlFor="teams-links" className="block text-sm font-bold text-slate-800 dark:text-slate-200">
        Teams or SharePoint links
      </label>
      <p id="teams-links-help" className={NOTE}>
        In Teams, choose ⋯ on a file or folder, then “Copy link”. Paste as many as you like, one per line. You can type a name before a link.
      </p>
      <textarea
        id="teams-links"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={keepLinks}
        aria-describedby="teams-links-help"
        placeholder={'Unit 1 notes - https://…sharepoint.com/…\nhttps://…sharepoint.com/…/Unit%202.pdf'}
        className={FIELD}
      />
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="button" onClick={find} className={PRIMARY}>Find links</button>
    </div>
  );
}

function MicrosoftFiles({ source, onPick }) {
  const [token, setToken] = useState(null);
  const [trail, setTrail] = useState([]); // the team and folders opened
  const [entries, setEntries] = useState([]);
  const [selected, setSelected] = useState(() => new Map());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hereRef = useRef(null);
  const attempt = useRef(0);

  // Ready before the click, so the browser lets the sign-in window open
  useEffect(() => {
    loadMicrosoftClient().catch(() => {});
  }, []);

  // The row just opened is gone: keep the keyboard at the current folder
  useEffect(() => {
    hereRef.current?.focus();
  }, [trail]);

  const load = async (nextTrail, accessToken) => {
    const here = nextTrail[nextTrail.length - 1];
    const list = !here && source === 'teams' ? await listTeams(accessToken) : await listFolder(accessToken, here);
    setEntries(list);
    setTrail(nextTrail);
  };

  const run = async (task) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      console.warn('Microsoft import:', err);
      setError(describeError(err, source));
    } finally {
      setBusy(false);
    }
  };

  // Not through `run`: pressing again while waiting reopens a window that was closed
  const connect = async () => {
    const mine = ++attempt.current;
    setBusy(true);
    setError('');
    try {
      const accessToken = await signInForToken(SCOPES[source]);
      await load([], accessToken);
      setToken(accessToken);
    } catch (err) {
      console.warn('Microsoft import:', err);
      if (mine === attempt.current) setError(describeError(err, source));
    } finally {
      if (mine === attempt.current) setBusy(false);
    }
  };

  const openFolder = (nextTrail) => run(() => load(nextTrail, token));

  if (!token) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-700 dark:text-slate-300">
          {source === 'teams'
            ? 'Sign in with your college account to pick files from your class teams. Your college’s IT team may need to approve this first.'
            : 'Sign in to pick files from your own OneDrive, including any you copied there from Teams.'}
        </p>
        <p className={NOTE}>Only the names and links of the files you pick are saved.</p>
        {error && <p role="alert" className={ERROR}>{error}</p>}
        <p role="status" className={NOTE}>{busy ? 'Finish signing in in the Microsoft window. Closed it? Open it again.' : ''}</p>
        <button type="button" onClick={connect} className={PRIMARY}>
          {busy ? 'Open sign-in window again' : 'Sign in with Microsoft'}
        </button>
      </div>
    );
  }

  const toItem = (entry) => ({
    url: entry.url,
    title: entry.name,
    resourceType: resourceTypeFor(entry.name),
    context: [...trail.map((step) => step.name), entry.name].join(' '),
  });
  const files = entries.filter((entry) => !entry.isFolder && !entry.isTeam);
  const allPicked = files.length > 0 && files.every((file) => selected.has(file.id));
  const toggle = (chosen, on) =>
    setSelected((current) => {
      const next = new Map(current);
      chosen.forEach((file) => (on ? next.set(file.id, toItem(file)) : next.delete(file.id)));
      return next;
    });
  const crumbs = [{ name: source === 'teams' ? 'Your teams' : 'OneDrive' }, ...trail];

  return (
    <div className="space-y-3">
      <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-sm">
        {crumbs.map((crumb, index) =>
          index === crumbs.length - 1 ? (
            <span key={index} ref={hereRef} tabIndex={-1} aria-current="location" className="font-bold text-slate-900 dark:text-white px-1 rounded focus:outline-none">
              {crumb.name}
            </span>
          ) : (
            <React.Fragment key={index}>
              <button type="button" onClick={() => openFolder(trail.slice(0, index))} className={`px-1 rounded underline text-blue-700 dark:text-blue-300 ${FOCUS}`}>
                {crumb.name}
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            </React.Fragment>
          )
        )}
      </nav>

      {busy && <p role="status" className={NOTE}>Loading…</p>}
      {error && <p role="alert" className={ERROR}>{error}</p>}

      {entries.length === 0 ? (
        <p className={NOTE}>{source === 'teams' && !trail.length ? 'No teams found on this account.' : 'This folder is empty.'}</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 p-1 list-none">
          {entries.map((entry) => (
            <li key={entry.id}>
              {entry.isTeam || entry.isFolder ? (
                <button
                  type="button"
                  onClick={() =>
                    openFolder([...trail, entry.isTeam ? { name: entry.name, teamId: entry.id } : { name: entry.name, driveId: entry.driveId, itemId: entry.id }])
                  }
                  className={ROW}
                >
                  {entry.isTeam ? <Users className="w-4 h-4 shrink-0" aria-hidden="true" /> : <Folder className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  <span className="min-w-0 truncate">{entry.name}</span>
                  <ChevronRight className="w-4 h-4 ml-auto shrink-0 text-slate-500" aria-hidden="true" />
                </button>
              ) : (
                <label className={`${ROW} cursor-pointer`}>
                  <input type="checkbox" checked={selected.has(entry.id)} onChange={(e) => toggle([entry], e.target.checked)} className="w-4 h-4 shrink-0" />
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 truncate">{entry.name}</span>
                </label>
              )}
            </li>
          ))}
        </ul>
      )}

      {files.length > 1 && (
        <label className="flex items-center gap-2 min-h-[44px] px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={allPicked} onChange={(e) => toggle(files, e.target.checked)} className="w-4 h-4" />
          Select all {files.length} files here
        </label>
      )}

      <button type="button" onClick={() => selected.size && onPick([...selected.values()])} aria-disabled={!selected.size} className={PRIMARY}>
        {selected.size ? `Review ${selected.size} file${selected.size === 1 ? '' : 's'}` : 'Select files to import'}
      </button>
    </div>
  );
}

/**
 * Import study resources from Microsoft Teams: pick files after signing in, or
 * paste their links. Mount it to open it.
 *
 * @param {Array<{id: string, code?: string, name: string}>} props.courses - subjects to file them under
 * @param {Set<string>} props.savedLinks - links already saved, which are skipped
 * @param {(rows: object[]) => Promise<object[]>} props.onImport - saves rows, returns the ones that failed
 */
export default function TeamsImportModal({ onClose, courses, savedLinks, onImport }) {
  const [source, setSource] = useState(SOURCES[0].id);
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const headingRef = useRef(null);
  const inReview = review !== null;

  useEffect(() => {
    if (inReview) headingRef.current?.focus();
  }, [inReview]);

  const startReview = (items) => {
    setError('');
    setReview(toImportRows(items, courses, savedLinks));
  };
  const changeRow = (url, patch) =>
    setReview((current) => ({ ...current, rows: current.rows.map((row) => (row.url === url ? { ...row, ...patch } : row)) }));
  const removeRow = (url) => {
    setReview((current) => ({ ...current, rows: current.rows.filter((row) => row.url !== url) }));
    headingRef.current?.focus();
  };

  const count = review?.rows.length || 0;
  const importRows = async () => {
    if (isImporting || !count) return;
    if (review.rows.some((row) => !row.title.trim())) {
      setError('Give every resource a title.');
      return;
    }
    setIsImporting(true);
    setError('');
    try {
      const failed = await onImport(review.rows.map((row) => ({ ...row, title: row.title.trim() })));
      if (!failed.length) {
        onClose();
        return;
      }
      setReview({ rows: failed, saved: 0, tooLong: 0 });
      setError(`${failed.length} couldn’t be saved. ${failed[0].error}`);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={isImporting ? () => {} : onClose}
      closeOnEscape={!isImporting}
      closeOnOverlayClick={false}
      title="Import from Teams"
      icon={<Download className="w-5 h-5 text-blue-700 dark:text-blue-400" />}
      footer={
        inReview ? (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => !isImporting && setReview(null)} aria-disabled={isImporting} className={SECONDARY}>
              Back
            </button>
            <button type="button" onClick={importRows} aria-disabled={isImporting || !count} className={PRIMARY}>
              {isImporting ? 'Importing…' : `Import ${count} resource${count === 1 ? '' : 's'}`}
            </button>
          </div>
        ) : null
      }
    >
      {/* Kept mounted behind the review, so "Back" returns to the same text and folder */}
      <div hidden={inReview} className="p-4 sm:p-5 space-y-4">
        {SOURCES.length > 1 && (
          <div role="group" aria-label="Where to import from" className="flex flex-wrap gap-2">
            {SOURCES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={source === option.id}
                onClick={() => setSource(option.id)}
                className={source === option.id ? PRIMARY : SECONDARY}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        {source !== 'links' && <MicrosoftFiles key={source} source={source} onPick={startReview} />}
        <div hidden={source !== 'links'}>
          <PasteLinks onFound={startReview} />
        </div>
      </div>

      {inReview && (
        <div className="p-4 sm:p-5 space-y-3">
          <h4 ref={headingRef} tabIndex={-1} className="text-sm font-bold text-slate-900 dark:text-white focus:outline-none">
            {count ? `${count} resource${count === 1 ? '' : 's'} ready to import` : 'Nothing new to import'}
          </h4>
          {review.saved > 0 && <p className={NOTE}>{review.saved} already in your resources, left out.</p>}
          {review.tooLong > 0 && <p className={NOTE}>{review.tooLong} left out because the link is too long. Use “Copy link” in Teams for a shorter one.</p>}
          {error && <p role="alert" className={ERROR}>{error}</p>}
          <ul className="space-y-3 list-none">
            {review.rows.map((row) => (
              <li key={row.url} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    aria-label="Title"
                    value={row.title}
                    maxLength={200}
                    aria-invalid={!row.title.trim()}
                    onChange={(e) => changeRow(row.url, { title: e.target.value })}
                    className={FIELD}
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(row.url)}
                    aria-label={`Remove ${row.title || 'this resource'}`}
                    className={`shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 ${FOCUS}`}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <select
                  aria-label={`Subject for ${row.title || 'this resource'}`}
                  value={row.courseId}
                  onChange={(e) => changeRow(row.url, { courseId: e.target.value })}
                  className={FIELD}
                >
                  <option value="">No subject</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code ? `${course.code}: ${course.name}` : course.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
