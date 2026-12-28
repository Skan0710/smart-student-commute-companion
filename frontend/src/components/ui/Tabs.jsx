import React, { useRef, useState, useEffect } from 'react';
import { animate } from 'framer-motion';

/**
 * Tabs - Spotlight Reusable Tab Strip
 *
 * Implements the spotlight navbar design across every secondary navbar
 * and tab navigation strip throughout the entire application.
 *
 * Features:
 * - Dynamic spotlight following cursor position
 * - Spring-animated ambience light tracking the active tab
 * - Accessible keyboard roving tabindex and arrow-key navigation
 * - Rounded pill container with glass border and backdrop blur
 *
 * @param {Object} props
 * @param {Array<{id: string, label: React.ReactNode, shortLabel?: React.ReactNode, icon?: React.ComponentType, count?: number, badge?: string, disabled?: boolean}>} props.tabs
 * @param {string} props.activeTab - Id of the currently selected tab
 * @param {Function} props.onChange - Called with the new tab id
 * @param {string} [props.ariaLabel='Sections'] - Accessible tablist label
 * @param {string} [props.idPrefix='tabs'] - Prefix used for tab/panel ids
 * @param {'sm'|'md'} [props.size='md'] - Control size
 * @param {string} [props.className=''] - Additional wrapper classes
 * @param {boolean} [props.fit=false] - On phones, lay the tabs out in two columns so none
 *   is scrolled out of view; a tab's `shortLabel` is used there if it has one
 */
export default function Tabs({
  tabs = [],
  activeTab,
  onChange,
  ariaLabel = 'Sections',
  idPrefix = 'tabs',
  size = 'md',
  className = '',
  fit = false,
}) {
  const listRef = useRef(null);
  const [hoverX, setHoverX] = useState(null);

  const spotlightX = useRef(0);
  const ambienceX = useRef(0);

  // Mouse move listener for spotlight effect
  useEffect(() => {
    const nav = listRef.current;
    if (!nav) return undefined;

    const handleMouseMove = (e) => {
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHoverX(x);
      spotlightX.current = x;
      nav.style.setProperty('--tab-spotlight-x', `${x}px`);
    };

    const handleMouseLeave = () => {
      setHoverX(null);
      const activeEl = nav.querySelector(`[data-tab-id="${activeTab}"]`);
      if (activeEl) {
        const navRect = nav.getBoundingClientRect();
        const itemRect = activeEl.getBoundingClientRect();
        const targetX = itemRect.left - navRect.left + itemRect.width / 2;

        animate(spotlightX.current, targetX, {
          type: 'spring',
          stiffness: 220,
          damping: 22,
          onUpdate: (v) => {
            spotlightX.current = v;
            nav.style.setProperty('--tab-spotlight-x', `${v}px`);
          },
        });
      }
    };

    nav.addEventListener('mousemove', handleMouseMove);
    nav.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      nav.removeEventListener('mousemove', handleMouseMove);
      nav.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [activeTab]);

  // Ambience active position tracking
  useEffect(() => {
    const nav = listRef.current;
    if (!nav) return;

    const activeEl = nav.querySelector(`[data-tab-id="${activeTab}"]`);
    if (activeEl) {
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;

      animate(ambienceX.current, targetX, {
        type: 'spring',
        stiffness: 240,
        damping: 24,
        onUpdate: (v) => {
          ambienceX.current = v;
          nav.style.setProperty('--tab-ambience-x', `${v}px`);
        },
      });
    }
  }, [activeTab]);

  // Edge fades tell the student there is more to scroll to; they only show when the strip overflows.
  useEffect(() => {
    const nav = listRef.current;
    if (!nav) return undefined;
    const update = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      nav.dataset.fadeStart = nav.scrollLeft > 4 ? 'true' : 'false';
      nav.dataset.fadeEnd = max > 4 && nav.scrollLeft < max - 4 ? 'true' : 'false';
    };
    update();
    nav.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      nav.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [tabs.length]);

  // Keep the selected tab visible (deep links and arrow keys can select an off-screen one)
  useEffect(() => {
    const nav = listRef.current;
    const activeEl = nav?.querySelector(`[data-tab-id="${activeTab}"]`);
    if (!nav || !activeEl) return;
    const left = activeEl.offsetLeft - 24;
    const right = activeEl.offsetLeft + activeEl.offsetWidth + 24;
    if (left < nav.scrollLeft) nav.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: right - nav.clientWidth, behavior: 'smooth' });
  }, [activeTab]);

  const handleKeyDown = (e) => {
    const enabled = tabs.filter((t) => !t.disabled);
    if (enabled.length === 0) return;

    const currentIdx = enabled.findIndex((t) => t.id === activeTab);
    let nextIdx = null;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (currentIdx + 1) % enabled.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (currentIdx - 1 + enabled.length) % enabled.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = enabled.length - 1;
    }

    if (nextIdx === null || nextIdx === currentIdx) return;
    e.preventDefault();

    const next = enabled[nextIdx];
    onChange?.(next.id);
    const nextButton = listRef.current?.querySelector(`[data-tab-id="${next.id}"]`);
    nextButton?.focus();
  };

  const isSmall = size === 'sm';
  const sizeClasses = isSmall
    ? 'min-h-[36px] px-3 py-1.5 text-xs'
    : 'min-h-[44px] px-4 py-2.5 text-xs sm:text-sm';

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`relative ${fit ? 'grid grid-cols-2 [&>button:last-child:nth-child(odd)]:col-span-2 rounded-3xl sm:inline-flex sm:flex-nowrap sm:rounded-full' : 'inline-flex flex-nowrap rounded-full'} items-center gap-1 p-1.5 bg-[#fbf9f5] dark:bg-slate-950 border border-[#d8d3c5] dark:border-white/[0.09] shadow-md shadow-slate-900/5 dark:shadow-none overflow-x-auto max-w-full font-sans transition-all scroll-fade-x no-scrollbar ${className}`}
      style={{
        '--tab-spotlight-color': 'var(--tab-spotlight-dynamic, rgba(128, 0, 32, 0.22))',
        '--tab-ambience-color': 'var(--tab-ambience-dynamic, rgba(128, 0, 32, 1))',
      }}
    >
      {/* 1. Mouse-following Spotlight Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300"
        style={{
          opacity: hoverX !== null ? 1 : 0,
          background: `radial-gradient(85px circle at var(--tab-spotlight-x, 50%) 100%, var(--tab-spotlight-color, rgba(255, 255, 255, 0.22)) 0%, transparent 60%)`,
        }}
      />

      {/* 2. Active Ambience Underglow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 w-full h-[2.5px] z-[1] ${fit ? 'max-sm:hidden' : ''}`}
        style={{
          background: `radial-gradient(65px circle at var(--tab-ambience-x, 50%) 0%, var(--tab-ambience-color, rgba(255, 255, 255, 0.95)) 0%, transparent 100%)`,
        }}
      />

      {/* Tab Buttons */}
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={tab.disabled}
            data-tab-id={tab.id}
            onClick={() => !tab.disabled && onChange?.(tab.id)}
            className={`relative z-10 inline-flex items-center shrink-0 whitespace-nowrap gap-2 rounded-full font-semibold transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${sizeClasses} ${fit ? 'justify-center max-sm:gap-1.5 max-sm:px-2' : ''} ${
              isActive
                ? 'bg-[#800020] text-white shadow-md shadow-[#800020]/25 dark:bg-blue-600 dark:text-white dark:shadow-black/30'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            {fit && tab.shortLabel ? (
              <>
                <span className="whitespace-nowrap sm:hidden">{tab.shortLabel}</span>
                <span className="whitespace-nowrap max-sm:hidden">{tab.label}</span>
              </>
            ) : (
              <span className="whitespace-nowrap">{tab.label}</span>
            )}
            {(typeof tab.count === 'number' || tab.badge) && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? 'bg-white/20 text-white dark:bg-white/25 dark:text-white font-extrabold'
                    : 'bg-[#edeae2] text-[#800020] dark:bg-slate-800 dark:text-blue-300'
                }`}
              >
                {typeof tab.count === 'number' ? tab.count : tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * TabPanel - Panel that pairs with a Tabs instance.
 * Renders the active panel only and wires aria-labelledby correctly.
 */
export function TabPanel({ idPrefix = 'tabs', tabId, children, className = '' }) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${tabId}`}
      aria-labelledby={`${idPrefix}-tab-${tabId}`}
      tabIndex={0}
      className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-xl ${className}`}
    >
      {children}
    </div>
  );
}
