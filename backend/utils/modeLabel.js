'use strict';

/** 'TRAIN' / 'train' -> 'Train', for titles students read. */
function modeLabel(mode) {
  const text = String(mode || 'transit').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** 'train' + 'delay' -> 'Train delay'; does not repeat the mode ('auto' + 'auto_refusal'). */
function disruptionLabel(mode, type) {
  const words = String(type || 'disruption').replace(/_/g, ' ').toLowerCase();
  const label = modeLabel(mode);
  if (words.startsWith(label.toLowerCase())) return words.charAt(0).toUpperCase() + words.slice(1);
  return `${label} ${words}`;
}

module.exports = { modeLabel, disruptionLabel };
