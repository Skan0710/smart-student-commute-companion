import React from 'react';
import { Plus } from 'lucide-react';

/** The small "Add …" button in a section header. */
export default function AddButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950"
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
