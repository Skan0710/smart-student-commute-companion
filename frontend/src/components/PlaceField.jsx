import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { request } from '../services/api';
import { placeLabel, splitPin, withPin } from '../utils/pinnedPlace';

const SEARCH_DELAY_MS = 350;

/** A From or To box that offers real places as the student types, so none is guessed. */
export default function PlaceField({ id, value, onChange, onFocus, className, ...inputProps }) {
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState(''); // the words the results belong to
  const latest = useRef('');

  // Only what the student types is searched, not a value set by a chip or the map
  useEffect(() => {
    latest.current = query;
    if (query.trim().length < 3) {
      setResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await request(`/places/search?q=${encodeURIComponent(query.trim())}`);
        if (latest.current !== query) return;
        setResults(data?.results || []);
        setSearched(query);
        setActive(-1);
      } catch {
        setResults([]);
      }
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const open = isOpen && results.length > 0;
  // Only while the box still holds the words that were searched
  const isCurrent = query.trim().length >= 3 && searched === query && placeLabel(value) === query;
  const noMatch = isCurrent && results.length === 0;
  const close = () => {
    setIsOpen(false);
    setActive(-1);
  };

  const choose = (place) => {
    onChange(withPin(place.label, place.lat, place.lon));
    setQuery('');
    setResults([]);
    close();
  };

  const onKeyDown = (event) => {
    if (!open) return;
    // Enter with nothing highlighted sends the form, so the list gets out of the way
    if (event.key === 'Enter' && active < 0) close();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i < 0 && step < 0 ? results.length - 1 : (i + step + results.length) % results.length));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(results[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  const listId = `${id}-suggestions`;

  return (
    <div className="relative">
      <input
        {...inputProps}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={placeLabel(value)}
        onFocus={onFocus}
        onBlur={close}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          // Editing the words drops the spot that went with them
          onChange(event.target.value);
          setQuery(event.target.value);
          setIsOpen(true);
        }}
        className={className}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Matching places"
        hidden={!open}
        className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1"
      >
        {results.map((place, i) => (
          <li
            key={`${place.label}-${place.lat}-${place.lon}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keeps focus in the box, so the list is still there when the click lands
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(place)}
            className={`min-h-11 cursor-pointer px-3 py-1.5 ${i === active ? 'bg-blue-50 dark:bg-blue-950/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
          >
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">{place.label}</span>
            {place.detail && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{place.detail}</span>}
          </li>
        ))}
      </ul>
      <p role="status" className={noMatch ? 'mt-1 text-xs text-slate-700 dark:text-slate-300' : 'sr-only'}>
        {noMatch
          ? 'No places found. Try a nearby landmark, or use “Pick on map”.'
          : isCurrent ? `${results.length} place${results.length === 1 ? '' : 's'} found` : ''}
      </p>
      {splitPin(value).lat !== undefined && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
          <MapPin className="w-3 h-3" aria-hidden="true" />
          Exact spot set
        </p>
      )}
    </div>
  );
}
