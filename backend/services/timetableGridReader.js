/**
 * Reads a ruled timetable cell by cell. The table's lines say which day a cell
 * belongs to and how many periods it covers, so each cell can be OCR'd on its
 * own without the text of neighbouring cells running into it.
 *
 * Expects weekdays along the top and time ranges down the first column. Returns
 * no cells for anything else, so the caller can try another reader.
 */

const os = require('os');
const { execFile } = require('child_process');
const sharp = require('sharp');

// Ruled lines turn pale when a scan is enlarged; shaded cells stay above this
const DARK = 190;
const OCR_WIDTH = 4600;
// Thinner than this, a ruled line can break up or vanish
const MIN_WIDTH = 2400;
const CONCURRENCY = Math.min(8, os.cpus().length);

/** Positions whose dark share reaches `share`, with neighbours merged into one line. */
function findLines(length, shareAt, share) {
  const runs = [];
  for (let i = 0; i < length; i++) {
    if (shareAt(i) < share) continue;
    const last = runs[runs.length - 1];
    if (last && i - last[1] <= 2) last[1] = i;
    else runs.push([i, i]);
  }
  return runs.map(([a, b]) => Math.round((a + b) / 2));
}

/**
 * A photo or scan is rarely level, and a fraction of a degree is enough to break
 * the lines apart. Finds the tilt at which dark pixels gather into the fewest rows.
 */
async function straighten(original) {
  const { width } = await sharp(original).metadata();
  // Contrast is stretched so faint lines still count as dark. A picture already
  // this wide has been prepared by the app, and stretching it twice loses strokes
  const buffer = width >= MIN_WIDTH ? original : await sharp(original)
    .flatten({ background: '#fff' })
    .greyscale()
    .normalise()
    .resize({ width: MIN_WIDTH })
    .png()
    .toBuffer();
  const { data, info } = await sharp(buffer)
    .flatten({ background: '#fff' })
    .greyscale()
    .resize({ width: 1200, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const points = [];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * info.channels] < DARK) points.push(x, y);
  }

  const sharpness = (degrees) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Map();
    for (let i = 0; i < points.length; i += 2) {
      const row = Math.round(points[i + 1] - points[i] * slope);
      rows.set(row, (rows.get(row) || 0) + 1);
    }
    let total = 0;
    for (const count of rows.values()) total += count * count;
    return total;
  };

  let tilt = 0;
  let best = sharpness(0);
  for (let step = -30; step <= 30; step++) {
    const score = sharpness(step / 10);
    if (score > best) [tilt, best] = [step / 10, score];
  }
  return tilt === 0 ? buffer : sharp(buffer).flatten({ background: '#fff' }).rotate(-tilt, { background: '#fff' }).png().toBuffer();
}

async function loadPage(buffer) {
  const { data, info } = await sharp(buffer)
    .flatten({ background: '#fff' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const step = info.channels;
  const dark = (x, y) => data[(y * width + x) * step] < DARK;

  /** Longest unbroken dark stretch of a pixel row, allowing for a one-pixel wobble. */
  const longestRun = (y) => {
    let best = 0;
    let run = 0;
    for (let x = 0; x < width; x++) {
      run = dark(x, y) || (y > 0 && dark(x, y - 1)) || (y + 1 < height && dark(x, y + 1)) ? run + 1 : 0;
      if (run > best) best = run;
    }
    return best;
  };

  const verticalLines = (top, bottom) => findLines(width, (x) => {
    let n = 0;
    for (let y = top; y <= bottom; y++) n += dark(x, y) || (x + 1 < width && dark(x + 1, y)) ? 1 : 0;
    return n / (bottom - top + 1);
  }, 0.7);

  /** Horizontal borders inside one column. */
  const bordersBetween = (left, right) => {
    const from = left + 4;
    const to = right - 4;
    if (to - from < 10) return [];
    return findLines(height, (y) => {
      let n = 0;
      for (let x = from; x < to; x++) {
        n += dark(x, y) || (y > 0 && dark(x, y - 1)) || (y + 1 < height && dark(x, y + 1)) ? 1 : 0;
      }
      return n / (to - from);
    }, 0.75);
  };

  const inkShare = (left, top, right, bottom) => {
    let n = 0;
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) n += dark(x, y) ? 1 : 0;
    return n / Math.max(1, (right - left) * (bottom - top));
  };

  return { buffer, width, height, longestRun, verticalLines, bordersBetween, inkShare };
}

function runTesseract(binary, image) {
  return new Promise((resolve) => {
    const child = execFile(
      binary,
      ['stdin', 'stdout', '--psm', '6', '-l', 'eng', '--dpi', '300'],
      // One thread each: the cells themselves already run in parallel
      { timeout: 20000, env: { ...process.env, OMP_THREAD_LIMIT: '1' } },
      (err, stdout) => resolve((stdout || '').trim())
    );
    child.stdin.on('error', () => {});
    child.stdin.end(image);
  });
}

/** The text inside one cell; '' for an empty or shaded one, without running OCR. */
async function readCell(page, binary, { left, top, right, bottom }) {
  const inset = Math.max(3, Math.round(page.width / 400));
  const x = left + inset;
  const y = top + inset;
  const w = right - left - 2 * inset;
  const h = bottom - top - 2 * inset;
  if (w < 8 || h < 8 || page.inkShare(x, y, x + w, y + h) < 0.004) return '';

  const scale = Math.min(4, Math.max(1, OCR_WIDTH / page.width));
  const image = await sharp(page.buffer)
    .flatten({ background: '#fff' })
    .extract({ left: x, top: y, width: w, height: h })
    .greyscale()
    .resize({ width: Math.round(w * scale) })
    .normalise()
    .extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#fff' })
    .png()
    .toBuffer();
  return runTesseract(binary, image);
}

async function mapLimit(items, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]);
    }
  }));
  return results;
}

const pairs = (lines) => lines.slice(1).map((end, i) => [lines[i], end]);

/** A period whose label could not be read is bounded by its neighbours. */
function fillGaps(periods) {
  return periods.map((period, i) => {
    if (period.start) return period;
    const start = periods[i - 1]?.end;
    const end = periods[i + 1]?.start;
    return start && end && end > start ? { ...period, start, end } : period;
  }).filter((period) => period.start);
}

/**
 * @param {Buffer} buffer - image of the timetable
 * @param {object} options
 * @param {string} options.binary - Tesseract executable
 * @param {(text: string) => string|null} options.dayOf - weekday named by a header cell
 * @param {(text: string) => {start: string, end: string}|null} options.periodOf - time range in a label cell
 * @returns {Promise<Array<{day: string, startTime: string, endTime: string, text: string}>>}
 */
async function readTimetableGrid(buffer, { binary, dayOf, periodOf }) {
  const page = await loadPage(await straighten(buffer));

  const wide = findLines(page.height, (y) => page.longestRun(y) / page.width, 0.5);
  if (wide.length < 2) return [];
  const top = wide[0];
  const bottom = wide[wide.length - 1];
  const columns = pairs(page.verticalLines(top, bottom));
  if (columns.length < 4) return [];

  // First column: the header cell, then one cell for each period
  const [labelLeft, labelRight] = columns[0];
  const rows = pairs(page.bordersBetween(labelLeft, labelRight).filter((y) => y >= top - 4));
  if (rows.length < 3) return [];
  const [headerTop, headerBottom] = rows[0];

  const headers = await mapLimit(columns.slice(1), ([left, right]) =>
    readCell(page, binary, { left, top: headerTop, right, bottom: headerBottom }));
  const days = columns.slice(1)
    .map(([left, right], i) => ({ left, right, day: dayOf(headers[i]) }))
    .filter((column) => column.day);
  if (days.length < 3) return [];

  const labels = await mapLimit(rows.slice(1), ([rowTop, rowBottom]) =>
    readCell(page, binary, { left: labelLeft, top: rowTop, right: labelRight, bottom: rowBottom }));
  const periods = fillGaps(rows.slice(1).map(([rowTop, rowBottom], i) => ({
    middle: (rowTop + rowBottom) / 2,
    ...periodOf(labels[i])
  })));
  if (periods.length < 2) return [];

  const boxes = [];
  for (const { left, right, day } of days) {
    const borders = page.bordersBetween(left, right).filter((y) => y >= headerBottom - 4);
    for (const [boxTop, boxBottom] of pairs(borders)) {
      const covered = periods.filter((p) => p.middle > boxTop && p.middle < boxBottom);
      if (covered.length === 0) continue;
      boxes.push({
        left, right, top: boxTop, bottom: boxBottom, day,
        startTime: covered[0].start,
        endTime: covered[covered.length - 1].end
      });
    }
  }

  const texts = await mapLimit(boxes, (box) => readCell(page, binary, box));
  return boxes
    .map(({ day, startTime, endTime }, i) => ({ day, startTime, endTime, text: texts[i] }))
    .filter((cell) => cell.text);
}

module.exports = { readTimetableGrid };
