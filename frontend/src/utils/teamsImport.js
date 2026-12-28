/**
 * Turns Microsoft Teams, SharePoint and OneDrive links and files into study
 * resources.
 */

const URL_PATTERN = /https?:\/\/[^\s<>"']+/g;
const MAX_URL_LENGTH = 1000; // what the resources API accepts
const DOCUMENT = /\.(pdf|docx?|pptx?|xlsx?|odt|odp|ods)$/i;
const NOTE = /\.(txt|md|one)$/i;
const TEAMS_HOST = /(^|\.)teams\.(microsoft\.com|cloud\.microsoft)$/i;

// A sharing link (".../:b:/s/Team/Eab…") says what the file is, but not its name
const SHARED_KINDS = {
  b: ['PDF', 'document'],
  w: ['Word document', 'document'],
  p: ['Presentation', 'document'],
  x: ['Spreadsheet', 'document'],
  t: ['Text file', 'note'],
  o: ['Notebook', 'note'],
  f: ['Folder', 'link'],
  v: ['Video', 'link'],
  u: ['File', 'link'],
};

export function resourceTypeFor(name) {
  if (DOCUMENT.test(name)) return 'document';
  if (NOTE.test(name)) return 'note';
  return 'link';
}

const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const clip = (text) => text.trim().slice(0, 200);

/** What a single link points at, or null if it is not a web address. */
function describeLink(link) {
  let parsed;
  try {
    parsed = new URL(link);
  } catch {
    return null;
  }

  // A Teams "open file" link wraps the file's own address, which is shorter and names it
  const inner = TEAMS_HOST.test(parsed.hostname) && parsed.searchParams.get('objectUrl');
  if (inner) return describeLink(inner) || null;

  const segments = parsed.pathname.split('/').filter(Boolean).map(decode);
  const teamAt = segments.findIndex((segment) => /^(sites|teams|s)$/i.test(segment));
  const team = teamAt >= 0 ? segments[teamAt + 1] || '' : '';
  const shared = parsed.pathname.match(/^\/:([a-z]):\//i);
  const fileName = parsed.searchParams.get('file');

  let title;
  let resourceType;
  if (fileName) {
    title = fileName;
    resourceType = resourceTypeFor(title);
  } else if (shared) {
    const [kind, type] = SHARED_KINDS[shared[1].toLowerCase()] || SHARED_KINDS.u;
    title = team ? `${kind} from ${team}` : kind;
    resourceType = type;
  } else {
    title = segments[segments.length - 1] || parsed.hostname;
    resourceType = resourceTypeFor(title);
  }

  return { url: link, title: clip(title), resourceType, context: [...segments, title].join(' ') };
}

/** @param {string} text - pasted text holding one or more links, each optionally after its name */
export function parseLinks(text) {
  const found = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const matches = line.match(URL_PATTERN) || [];
    for (const raw of matches) {
      const link = raw.replace(/[.,;!]+$/, '');
      const item = describeLink(link);
      if (!item || found.has(item.url)) continue;
      // "Unit 1 notes - https://…" names its own link
      const before = matches.length === 1 ? line.slice(0, line.indexOf(raw)).replace(/[\s\-–—:|<([]+$/, '').trim() : '';
      found.set(item.url, { ...item, title: clip(before || item.title), context: `${item.context} ${before}` });
    }
  }
  return [...found.values()];
}

const squash = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The course a file most likely belongs to, going by its name, folder and team.
 * A course name may appear anywhere; a code only as a word in capitals, so
 * "IS" does not match the word "is".
 */
export function guessCourseId(text, courses) {
  const flat = squash(text);
  const byName = courses
    .filter((course) => squash(course.name).length > 3 && flat.includes(squash(course.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (byName) return byName.id;

  const byCode = courses.find(
    (course) => course.code?.length > 1 && new RegExp(`(^|[^A-Za-z0-9])${escapeRegExp(course.code)}([^A-Za-z0-9]|$)`).test(text)
  );
  return byCode?.id || '';
}

/** A Teams deep link or tracking query can be too long to store; a file's plain address still opens it. */
function fitUrl(url) {
  if (url.length <= MAX_URL_LENGTH) return url;
  const bare = url.split(/[?#]/)[0];
  return bare.length <= MAX_URL_LENGTH && /\.[a-z0-9]{2,5}$/i.test(bare) ? bare : null;
}

/** The rows to review before importing, leaving out links that are already saved. */
export function toImportRows(items, courses, savedLinks) {
  const rows = [];
  let saved = 0;
  let tooLong = 0;
  for (const item of items) {
    const url = fitUrl(item.url);
    if (!url) tooLong += 1;
    else if (savedLinks.has(url)) saved += 1;
    else rows.push({ url, title: item.title, resourceType: item.resourceType, courseId: guessCourseId(item.context, courses) });
  }
  return { rows, saved, tooLong };
}
