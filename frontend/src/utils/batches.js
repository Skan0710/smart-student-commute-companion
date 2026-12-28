/**
 * Parallel groups in a scanned timetable, such as lab batches I1-1 and I1-2.
 * A student attends one group of each family (the part before the last dash).
 */
const familyOf = (batch) => batch.slice(0, batch.lastIndexOf('-'));

/** The families that offer a choice, each with its batches in order. */
export function batchGroups(slots) {
  const families = new Map();
  for (const { batch } of slots) {
    if (!batch) continue;
    if (!families.has(familyOf(batch))) families.set(familyOf(batch), new Set());
    families.get(familyOf(batch)).add(batch);
  }
  return [...families]
    .filter(([, batches]) => batches.size > 1)
    .map(([family, batches]) => ({ family, batches: [...batches].sort() }));
}

/** True for a class that belongs to a batch the student did not choose. */
export function isOtherBatch(slot, chosen) {
  if (!slot.batch) return false;
  const pick = chosen[familyOf(slot.batch)];
  return Boolean(pick) && pick !== slot.batch;
}
