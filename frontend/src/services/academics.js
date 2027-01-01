import { request, AI_TIMEOUT_MS, OCR_TIMEOUT_MS } from './api';
import { readAuthToken } from '../utils/authSession';
import {
  formatDueDate,
  formatTimeRange,
  formatDuration,
  formatFileSize,
  formatWeekday,
  titleCase,
} from '../utils/formatters';
import { coursesFromSchedule } from '../utils/scheduleCourses';
import { DAY_MARKER_TYPES, holidayOn } from '../utils/holidays';

/**
 * Academics, Courses, Calendar & Study Service
 * Handles endpoints for Subsystems A, B, C, D
 *
 * Every student endpoint here is authenticated, so:
 * - Signed-in students get their real data, adapted from the backend's
 *   camelCase rows to the shapes the screens render. Failures REJECT so the
 *   screen can show an error with a retry — never a silent stand-in.
 * - Guests (no session) get clearly labelled SAMPLE data without a pointless
 *   401 round trip. Results carry `isSample` so the UI can say so.
 */

const LIST_LIMIT = 50; // backend page-size cap for list endpoints

const isSignedIn = () => Boolean(readAuthToken());

/** Every saved resource: the API gives at most one page at a time, and an import can exceed it. */
async function loadResources() {
  const resources = [];
  let response;
  let page = 0;
  do {
    page += 1;
    response = await request(`/student/resources?limit=${LIST_LIMIT}&page=${page}`);
    resources.push(...(response?.resources || []));
  } while (page < Math.min(response?.pagination?.totalPages || 1, 20));
  return resources;
}

const RESOURCE_TYPE_LABELS = {
  note: 'Note',
  link: 'Link',
  reference: 'Reference',
  document: 'Document',
  other: 'Resource',
};

// ─── Sample data (guests only — always flagged `isSample`) ──────────────────

const SAMPLE_COURSES = [
  { id: 'sample-c1', code: 'CS 301', name: 'Design and Analysis of Algorithms', faculty: 'Dr. Mehta', credits: 4, room: 'Lab 402', color: '#2563EB', active: true },
  { id: 'sample-c2', code: 'CS 302', name: 'Database Management Systems', faculty: 'Prof. Sharma', credits: 4, room: 'Room 312', color: '#059669', active: true },
  { id: 'sample-c3', code: 'CS 305', name: 'Operating Systems & Virtualization', faculty: 'Dr. Rao', credits: 3, room: 'Auditorium B', color: '#7C3AED', active: true },
  { id: 'sample-c4', code: 'CS 308', name: 'Web Computing & Modern Frameworks', faculty: 'Prof. Desai', credits: 3, room: 'Lab 201', color: '#EA580C', active: true },
];

const SAMPLE_ASSIGNMENTS = [
  { id: 'sample-a1', title: 'Dynamic Programming & Graph Algorithms Problem Set', courseCode: 'CS 301', subjectName: 'Design and Analysis of Algorithms', courseName: 'Design and Analysis of Algorithms', dueDate: 'Tomorrow, 11:59 PM', priority: 'high', status: 'pending', estimatedHours: 3 },
  { id: 'sample-a2', title: 'SQL Query Optimization & Indexing Lab Sheet', courseCode: 'CS 302', subjectName: 'Database Management Systems', courseName: 'Database Management Systems', dueDate: 'Thursday, 5:00 PM', priority: 'medium', status: 'in_progress', estimatedHours: 2 },
  { id: 'sample-a3', title: 'Kernel Threading and Synchronization Demo', courseCode: 'CS 305', subjectName: 'Operating Systems & Virtualization', courseName: 'Operating Systems & Virtualization', dueDate: 'Next Monday', priority: 'low', status: 'completed', estimatedHours: 4 },
];

const SAMPLE_EVENTS = [
  { id: 'sample-e1', title: 'Algorithms Lecture & Analysis', time: '09:00 AM – 10:30 AM', location: 'Hall 402', type: 'lecture', repeatsWeekly: true },
  { id: 'sample-e2', title: 'DBMS Practical Lab & Tuning', time: '11:00 AM – 01:00 PM', location: 'Lab 312', type: 'lab', repeatsWeekly: true },
  { id: 'sample-e3', title: 'Peer Study Group: Operating Systems', time: '03:30 PM – 05:00 PM', location: 'Central Library Room 4', type: 'study' },
];

const SAMPLE_RESOURCES = [
  { id: 'sample-r1', title: 'Mumbai University Algorithms Question Bank (2020-2025)', type: 'Document', size: '4.2 MB', course: 'Design and Analysis of Algorithms', subjectName: 'Design and Analysis of Algorithms', courseCode: 'CS 301', link: null },
  { id: 'sample-r2', title: 'Distributed Systems & Microservices Cheatsheet', type: 'Reference', size: '1.1 MB', course: 'Operating Systems & Virtualization', subjectName: 'Operating Systems & Virtualization', courseCode: 'CS 305', link: null },
  { id: 'sample-r3', title: 'Database Normalization & Transaction Isolation Notes', type: 'Note', size: '2.8 MB', course: 'Database Management Systems', subjectName: 'Database Management Systems', courseCode: 'CS 302', link: null },
  { id: 'sample-r4', title: 'React & Tailwind Modern Patterns Starter Repo', type: 'Link', size: '', course: 'Web Computing & Modern Frameworks', subjectName: 'Web Computing & Modern Frameworks', courseCode: 'CS 308', link: null },
];

const SAMPLE_PLAN = {
  id: 'sample-plan',
  title: 'Weekly Academic Mastery Plan (Mid-Term Prep)',
  status: 'active',
  allocatedHours: 7,
  completedHours: 3.5,
  targetCompletion: 50,
  aiExplanation: {
    provider: 'Gemini 1.5 Flash AI',
    executiveSummary: 'Personalized 7-hour study strategy balancing upcoming algorithm deadlines, lab deliverables, and daily commute routines.',
    requirementsBreakdown: 'Current requirements include 3 core deliverables: Dynamic Programming problem set (high urgency), SQL Indexing lab sheet, and Kernel Threading demo. Total focused work required: 7 hours.',
    strategyWhy: '• Spaced Cognitive Focus: Intensive algorithmic problem solving is scheduled early in the week when focus is highest.\n• 24-Hour Buffer: Work sessions conclude at least one full day ahead of due dates to allow proofreading and submission.\n• Timetable Harmony: Study blocks are slotted directly around your class hours without calendar clashes.',
    commuteStudyTips: '• Transit Study: Review SQL query optimization notes and data structure cheatsheets on your mobile while commuting via the A-422 bus or Western Line locals.',
    keyMilestones: [
      'Complete Dynamic Programming problem set before Tuesday deadline.',
      'Execute SQL indexing lab sheet with 2-hour pre-submission buffer.',
      'Draft and verify Kernel threading simulator code before weekend.'
    ]
  },
  items: [
    { id: 'sample-p1', title: 'Complete Dynamic Programming Problems 1-15', duration: '2 h', day: 'Monday', status: 'completed', priority: 'high', minutes: 120 },
    { id: 'sample-p2', title: 'Revise SQL Joins and Query Optimization', duration: '1 h 30 min', day: 'Tuesday', status: 'completed', priority: 'medium', minutes: 90 },
    { id: 'sample-p3', title: 'Operating Systems Process Scheduling Simulator', duration: '2 h', day: 'Wednesday', status: 'in_progress', priority: 'medium', minutes: 120 },
    { id: 'sample-p4', title: 'Web App State Management Review & Practice', duration: '1 h 30 min', day: 'Thursday', status: 'planned', priority: 'low', minutes: 90 },
  ],
};

// ─── Adapters: backend rows → UI shapes ─────────────────────────────────────

const courseLabelOf = (courseMap, courseId) => {
  const course = courseMap.get(courseId);
  return course ? course.code || course.name : '';
};

const courseNameOf = (courseMap, courseId) => {
  const course = courseMap.get(courseId);
  return course ? course.name || course.code : '';
};

function normalizeCourse(course) {
  return {
    id: course.id,
    code: course.code || '',
    name: course.name,
    faculty: course.instructor || '',
    credits: course.credits,
    room: '',
    color: course.color,
    active: !course.archived,
  };
}

function normalizeAssignment(assignment, courseMap) {
  const cId = assignment.courseId || assignment.course_id || assignment.courseCode || assignment.course_code;
  const course = courseMap.get(cId) || (cId != null ? courseMap.get(String(cId)) : null) || (assignment.courseCode ? courseMap.get(assignment.courseCode) : null);
  const subjectName = course?.name || assignment.subjectName || assignment.courseName || assignment.subject || courseNameOf(courseMap, cId);
  return {
    id: assignment.id,
    title: assignment.title,
    courseCode: course?.code || assignment.courseCode || assignment.course_code || courseLabelOf(courseMap, cId),
    courseName: subjectName || course?.name || '',
    subjectName: subjectName || course?.name || '',
    dueDate: formatDueDate(assignment.dueDate),
    dueAt: assignment.dueDate,
    priority: assignment.priority,
    status: assignment.status,
    estimatedHours: null,
  };
}

/**
 * Classes for the timetable view: the next 60 days, with a weekly class listed once.
 */
function loadTimetableEvents() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = start.getTime() + 60 * 86400000;
  return request(`/calendar/range?start=${start.getTime()}&end=${end}`).then((res) => {
    const seen = new Set();
    return (res?.events || []).filter(
      (event) => !DAY_MARKER_TYPES.includes(event.eventType) && !seen.has(event.id) && seen.add(event.id)
    );
  });
}

/** The student's own breaks and the listed holidays their college works. */
async function loadDayMarkers() {
  const lists = await Promise.all(
    DAY_MARKER_TYPES.map((type) => request(`/calendar/events?event_type=${type}&limit=50`))
  );
  return lists.flatMap((res) => res?.events || []).filter((event) => event.status !== 'cancelled').map(normalizeEvent);
}

function normalizeEvent(event) {
  return {
    id: event.id,
    title: event.title,
    time: formatTimeRange(event.startTime, event.endTime),
    startTime: event.startTime,
    endTime: event.endTime,
    repeatsWeekly: event.repeatsWeekly,
    location: event.location || '',
    type: event.eventType,
    courseId: event.courseId || null,
  };
}

function normalizeResource(resource, courseMap) {
  const course = courseMap.get(resource.courseId);
  const subjectName = course?.name || (resource.course && !resource.course.startsWith('CS') ? resource.course : '') || courseLabelOf(courseMap, resource.courseId) || 'General Study Resources';
  return {
    id: resource.id,
    title: resource.title,
    type: RESOURCE_TYPE_LABELS[resource.resourceType] || titleCase(resource.resourceType) || 'Resource',
    size: formatFileSize(resource.fileSize),
    course: courseLabelOf(courseMap, resource.courseId) || subjectName,
    subjectName: course?.name || resource.subjectName || subjectName,
    courseCode: course?.code || resource.courseCode || '',
    link: resource.url || null,
  };
}

const roundToTenth = (value) => Math.round(value * 10) / 10;

function normalizeStudyPlan(response) {
  const plan = response?.plan;
  if (!plan) return null;

  const items = (response.items || [])
    .slice()
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || (a.plannedDate ?? 0) - (b.plannedDate ?? 0))
    .map((item) => ({
      id: item.id,
      title: item.title,
      duration: formatDuration(item.durationMinutes),
      day: formatWeekday(item.plannedDate),
      status: item.status,
      priority: item.priority,
      minutes: item.durationMinutes || 0,
    }));

  const totalMinutes = items.reduce((sum, item) => sum + item.minutes, 0);
  const doneMinutes = items
    .filter((item) => item.status === 'completed')
    .reduce((sum, item) => sum + item.minutes, 0);

  return {
    id: plan.id,
    title: plan.title,
    status: plan.status,
    items,
    summary: response.summary || null,
    aiExplanation: response.aiExplanation || plan.aiExplanation || response.summary?.aiExplanation || null,
    allocatedHours: roundToTenth(totalMinutes / 60),
    completedHours: roundToTenth(doneMinutes / 60),
    targetCompletion: totalMinutes > 0 ? Math.round((doneMinutes / totalMinutes) * 100) : null,
  };
}

// ─── Loaders ────────────────────────────────────────────────────────────────

const activeCourses = (response) => (response?.courses || []).filter((course) => !course.archived);

/**
 * Everything the Academic Hub screen shows, in one call.
 *
 * @returns {Promise<{courses: Array, assignments: Array, events: Array,
 *   resources: Array, plan: Object|null, isSample: boolean}>}
 */
export async function loadAcademicHub() {
  if (!isSignedIn()) {
    return {
      courses: SAMPLE_COURSES,
      assignments: SAMPLE_ASSIGNMENTS,
      events: SAMPLE_EVENTS,
      markers: [],
      resources: SAMPLE_RESOURCES,
      plan: SAMPLE_PLAN,
      isSample: true,
    };
  }

  const [coursesRes, assignmentsRes, timetableEvents, resources, planRes, markers] = await Promise.all([
    request(`/academic/courses?limit=${LIST_LIMIT}`),
    request(`/academic/assignments?limit=${LIST_LIMIT}`),
    loadTimetableEvents(),
    loadResources(),
    request('/student/study-plans/current'),
    loadDayMarkers(),
  ]);

  const rawCourses = activeCourses(coursesRes);
  const courseMap = new Map();
  for (const c of rawCourses) {
    if (c.id) courseMap.set(c.id, c);
    if (c.id != null) courseMap.set(String(c.id), c);
    if (c.code) courseMap.set(c.code, c);
    if (c.course_code) courseMap.set(c.course_code, c);
  }

  return {
    courses: [...rawCourses.map(normalizeCourse), ...coursesFromSchedule(timetableEvents, rawCourses)],
    assignments: (assignmentsRes?.assignments || [])
      .slice()
      .sort((a, b) => (a.dueDate ?? 0) - (b.dueDate ?? 0))
      .map((assignment) => normalizeAssignment(assignment, courseMap)),
    events: timetableEvents.map(normalizeEvent),
    markers,
    resources: resources.map((resource) => normalizeResource(resource, courseMap)),
    plan: normalizeStudyPlan(planRes),
    isSample: false,
  };
}

/**
 * The academic slice the main dashboard summarises (no resources).
 *
 * @returns {Promise<{courses: Array, assignments: Array, events: Array, plan: Object|null, isSample: boolean}>}
 */
export async function loadAcademicSnapshot() {
  if (!isSignedIn()) {
    return {
      courses: SAMPLE_COURSES,
      assignments: SAMPLE_ASSIGNMENTS,
      // Even the sample day has no lectures on a holiday
      events: holidayOn(new Date()) ? [] : SAMPLE_EVENTS,
      timetable: [],
      markers: [],
      plan: SAMPLE_PLAN,
      isSample: true,
    };
  }

  const [coursesRes, assignmentsRes, todayRes, planRes, timetableEvents, markers] = await Promise.all([
    request(`/academic/courses?limit=${LIST_LIMIT}`),
    request(`/academic/assignments?limit=${LIST_LIMIT}`),
    request('/calendar/today'),
    request('/student/study-plans/current'),
    loadTimetableEvents(),
    loadDayMarkers(),
  ]);

  const rawCourses = activeCourses(coursesRes);
  const courseMap = new Map();
  for (const c of rawCourses) {
    if (c.id) courseMap.set(c.id, c);
    if (c.id != null) courseMap.set(String(c.id), c);
    if (c.code) courseMap.set(c.code, c);
    if (c.course_code) courseMap.set(c.course_code, c);
  }

  return {
    courses: [...rawCourses.map(normalizeCourse), ...coursesFromSchedule(timetableEvents, rawCourses)],
    assignments: (assignmentsRes?.assignments || [])
      .slice()
      .sort((a, b) => (a.dueDate ?? 0) - (b.dueDate ?? 0))
      .map((assignment) => normalizeAssignment(assignment, courseMap)),
    events: (todayRes?.events || []).map(normalizeEvent),
    // Every entry, for working out the study plan's day
    timetable: timetableEvents.map(normalizeEvent),
    markers,
    plan: normalizeStudyPlan(planRes),
    isSample: false,
  };
}

/**
 * Today's timetable only (used by the commute planner's "next class" card).
 * Guests get no events — the planner shows a sign-in hint instead of a made-up class.
 *
 * @returns {Promise<{events: Array, markers?: Array, isSignedIn: boolean}>}
 */
export async function loadTodaySchedule() {
  if (!isSignedIn()) return { events: [], isSignedIn: false };
  const [todayRes, markers] = await Promise.all([request('/calendar/today'), loadDayMarkers()]);
  return { events: (todayRes?.events || []).map(normalizeEvent), markers, isSignedIn: true };
}

/** Re-read just the active study plan (after generating one). */
export async function getCurrentStudyPlan() {
  if (!isSignedIn()) return SAMPLE_PLAN;
  return normalizeStudyPlan(await request('/student/study-plans/current'));
}

// ─── Mutations (signed-in only; the screens gate these behind a session) ────

export function createCourse(courseData) {
  return request('/academic/courses', { method: 'POST', body: JSON.stringify(courseData) });
}

/** Its assignments and resources stay, without a course. */
export function deleteCourse(id) {
  return request(`/academic/courses/${id}`, { method: 'DELETE' });
}

export function createAssignment(assignmentData) {
  return request('/academic/assignments', { method: 'POST', body: JSON.stringify(assignmentData) });
}

export function updateAssignmentStatus(id, status) {
  return request(`/academic/assignments/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function deleteAssignment(id) {
  return request(`/academic/assignments/${id}`, {
    method: 'DELETE',
  });
}

export function deleteCalendarEvent(id) {
  return request(`/calendar/events/${id}`, { method: 'DELETE' });
}

export function createCalendarEvent(eventData) {
  return request('/calendar/events', { method: 'POST', body: JSON.stringify(eventData) });
}

export function createStudyResource(resourceData) {
  return request('/student/resources', { method: 'POST', body: JSON.stringify(resourceData) });
}

export function generateStudyPlan(preferences) {
  return request('/student/study-plans/generate', {
    method: 'POST',
    body: JSON.stringify(preferences || {}),
  }, AI_TIMEOUT_MS);
}

export function scanTimetableOcr(payload) {
  return request('/academic/timetable/scan', {
    method: 'POST',
    body: JSON.stringify(payload)
  }, OCR_TIMEOUT_MS);
}
