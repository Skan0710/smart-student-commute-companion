/**
 * Privacy policy content.
 *
 * Every statement describes what the code in this repository actually does
 * (see the verification checks in verify-frontend.js, which assert the third
 * parties and storage keys named here exist in the code). Facts the operator
 * has not decided are stated as such, never filled in: there is no legal
 * entity name, postal address, retention period or response time here
 * because none has been provided.
 */

/** Date this text was last reviewed against the code. */
export const PRIVACY_LAST_UPDATED = '31 December 2026';

/**
 * Third parties the app talks to, split by who makes the request.
 * `code` is a string that must appear in the source so the list cannot rot.
 */
export const THIRD_PARTIES = {
  fromBrowser: [
    { name: 'OpenStreetMap tile servers', purpose: 'draw the map', receives: 'your IP address and the map area you view', code: 'tile.openstreetmap.org' },
    { name: 'Google Fonts', purpose: 'load the Inter and Outfit typefaces', receives: 'your IP address and browser details', code: 'fonts.googleapis.com' },
    { name: 'unpkg (Leaflet stylesheet)', purpose: 'style the map', receives: 'your IP address and browser details', code: 'unpkg.com/leaflet' },
  ],
  fromServer: [
    { name: 'OpenStreetMap Nominatim', purpose: 'turn the places you type into map coordinates, and name a spot you click on the map', receives: 'the place text you entered or the spot you clicked (not your account details)', code: 'nominatim.openstreetmap.org' },
    { name: 'Photon by komoot', purpose: 'suggest matching places while you type in From and To', receives: 'the text typed so far, sent by our server (not your account details)', code: 'photon.komoot.io' },
    { name: 'OSRM (Open Source Routing Machine)', purpose: 'draw road routes', receives: 'the coordinates of your trip and of the stops along it', code: 'router.project-osrm.org' },
    { name: 'FOSSGIS OpenStreetMap routing', purpose: 'draw walking paths', receives: 'the coordinates where each walk starts and ends', code: 'routing.openstreetmap.de' },
    { name: 'Open-Meteo', purpose: 'fetch weather and rain forecasts', receives: 'area coordinates', code: 'api.open-meteo.com' },
  ],
  optional: [
    { name: 'Google Gemini', purpose: 'word the explanation of a route, only when the operator has configured it', receives: 'route facts such as modes, times and fares: no names, emails, account ids or tokens', code: 'generativelanguage.googleapis.com' },
    { name: 'Groq', purpose: 'answer campus chatbot questions, read scanned timetables, only when the operator has configured it', receives: 'the message you type, your pasted timetable text, the text read from your timetable image (or the image itself when its table lines cannot be followed): no account names, emails, ids or tokens', code: 'api.groq.com' },
    { name: 'Google Sign-In', purpose: 'let you sign in with your Google account, only when the operator has configured it', receives: 'your sign-in request; we receive your verified email address and name from Google', code: 'accounts.google.com/gsi/client' },
    { name: 'Microsoft (import from Teams)', purpose: 'let you pick study files from your own Microsoft account, only when the operator has configured it', receives: 'your Microsoft sign-in and requests to list your teams, folders and file names; this app saves only the names and links of the files you pick', code: 'graph.microsoft.com' },
  ],
};

/** Browser storage the app uses, with what each holds. */
export const DEVICE_STORAGE = [
  { key: 'smart_commute_auth_session', holds: 'your profile and a marker that you are signed in (the sign-in token itself is kept in an HttpOnly cookie that page scripts cannot read)' },
  { key: 'smart_commute_pending_sign_out', holds: 'a note that a sign-out still has to reach the server, if you signed out while offline' },
  { key: 'smart_commute_user_token', holds: 'a random anonymous identifier used when you vote on community reports' },
  { key: 'smart_commute_saved_commutes', holds: 'commutes you saved' },
  { key: 'smart_commute_profile_', holds: 'details you add on this device, such as department, home station and your study planner answers' },
  { key: 'smart_commute_recent_transit_searches', holds: 'your recent transit searches' },
  { key: 'smart_commute_app_preferences', holds: 'display and alert preferences' },
  { key: 'smart_commute_theme_preference', holds: 'light or dark theme' },
  { key: 'smart_commute_notification_read_state', holds: 'which notifications you have read' },
  { key: 'smart_commute_offline_queue', holds: 'community reports waiting to be sent when you are back online' },
  { key: 'smart_commute_pwa_analytics', holds: 'install and offline-use counters that stay on your device' },
  { key: 'msal.*', holds: 'your Microsoft sign-in, if you use import from Teams; kept only until you close the tab' },
];

/**
 * @param {{ analyticsEnabled?: boolean, contactEmail?: string }} [options]
 * @returns {{ updated: string, intro: string, sections: { id: string, heading: string, paragraphs?: string[], items?: string[] }[] }}
 */
export function getPrivacyPolicy({ analyticsEnabled = false, contactEmail = '' } = {}) {
  const analyticsSection = analyticsEnabled
    ? {
        id: 'analytics',
        heading: 'Analytics',
        paragraphs: [
          'This deployment can measure how the site is used with Google Analytics 4. It is off until you choose "Accept analytics" in the consent banner, and nothing is sent to Google Analytics before that. If you decline, no analytics script is loaded.',
          'When enabled, only the page you view (for example "planner" or "about") is reported. Routes, areas, colleges, reports, account details and other commute inputs are never sent. You can change your choice at any time with "Analytics settings" in the footer.',
        ],
      }
    : {
        id: 'analytics',
        heading: 'Analytics and tracking',
        paragraphs: [
          'This deployment does not load analytics, advertising or social-media trackers. The only usage counters (installs, offline use, cache hits) stay in your browser and are shown to you on the in-app analytics screen.',
        ],
      };

  const contactParagraph = contactEmail
    ? `To ask about, correct or delete your data, email ${contactEmail}.`
    : 'The operator of this deployment has not published a privacy contact address yet, so a contact route cannot be listed here.';

  return {
    updated: PRIVACY_LAST_UPDATED,
    intro:
      'This policy explains what Smart Student Companion stores and shares when you plan a commute, use the community features or create an account. It describes how the software behaves; the organisation operating a particular deployment has not been named here because no operator details have been provided.',
    sections: [
      {
        id: 'summary',
        heading: 'The short version',
        items: [
          'You can plan routes, read live alerts and search transit without an account.',
          'The app does not read your device location. You type an area (for example Andheri East) and your college. You may instead name your society or building, or click a spot on the map, and then that exact point is used.',
          'Signing in sets one essential session cookie that page scripts cannot read. The app sets no advertising or tracking cookies, and keeps a few settings in your browser storage, which you can clear.',
          'Map, routing and weather services receive place names or coordinates, never your name or email.',
          'Community reports and ride groups are visible to other users under a display name you choose.',
        ],
      },
      {
        id: 'information',
        heading: 'Information we handle',
        paragraphs: ['Depending on what you do, the app handles the following.'],
        items: [
          'Account details (optional): your email address, full name and college name. Your password is stored only as a salted scrypt hash, never in readable form. When you set a password, we check it against the Have I Been Pwned list of leaked passwords by sending only the first five characters of its SHA-1 hash, which cannot identify the password. If you sign in with Google, we receive your verified email address and name from Google; your Google password is never shared with us.',
          'Commute inputs: the starting place (which can be an exact spot, if you chose one), college, departure or arrival time, travel priority, walking tolerance and budget you enter. They are sent to the server to calculate routes. If you are signed in and use personalised features, commute preferences and related records are stored with your account.',
          'Community content: live reports (area, travel mode, message and the display name you choose), ride groups (areas, departure time, notes and display name) and route feedback (useful or not, tags and an optional comment). Reports and groups are visible to other users. Feedback is stored without your name or email. If you use "Took this trip?", the two stations or stops, the route, the fare and time shown and the figures you enter are stored, also without your name. If you are signed in when you post a report or group, the server records your account as its owner so only you (or an administrator) can change or delete it.',
          'Technical information: your IP address is used briefly to limit abuse. When you vote on a report, a random browser identifier is stored as the vote key; if your browser does not provide one, your IP address may be used instead.',
        ],
      },
      {
        id: 'device',
        heading: 'What stays on your device',
        paragraphs: [
          'Apart from the sign-in session cookie described below, the app sets no cookies. It uses your browser\'s local storage and a service worker (for offline use and faster loading) to remember the following. Clearing your browser data removes all of it.',
        ],
        items: DEVICE_STORAGE.map((entry) => `${entry.key}: ${entry.holds}`),
      },
      {
        id: 'cookies',
        heading: 'Cookies',
        paragraphs: [
          'When you sign in, the server sets a single strictly necessary cookie named sc_session. It holds your signed session token, is marked HttpOnly (page scripts, including any injected script, cannot read it), is sent only to this site, is marked Secure on HTTPS, and lasts until you sign out. It is renewed when you open the app, and lapses only if you do not open it for over a year. It is not used for tracking or advertising, and no cookie is set if you never sign in.',
        ],
      },
      {
        id: 'security',
        heading: 'How we protect your data',
        items: [
          'Passwords are stored only as salted scrypt hashes and are checked in constant time. Repeated failed sign-ins are rate limited.',
          'Your saved home area is encrypted in the database (AES-256-GCM) in production deployments, so a copied database file does not reveal it.',
          'Profile photos and timetable images are checked on the server (type, size, real image content) and re-encoded, which removes hidden metadata such as GPS coordinates.',
          'Text you post is stripped of script and markup before it is stored, and pages never render it as HTML.',
          'The service sends security headers, uses HTTPS with HSTS in production, and the cloud database (when used) enforces row-level security so one student cannot read another student\'s records.',
          'No system is perfectly secure. If you find a weakness, please tell the operator.',
        ],
      },
      {
        id: 'third-parties',
        heading: 'Services that receive information',
        paragraphs: [
          'Your browser contacts these services directly when you open the app, so they can see your IP address:',
        ],
        items: THIRD_PARTIES.fromBrowser.map((p) => `${p.name} (to ${p.purpose}): receives ${p.receives}.`),
      },
      {
        id: 'third-parties-server',
        heading: 'Services our server contacts for you',
        paragraphs: ['To plan a route, the server sends the minimum needed to these services. They do not receive your account details:'],
        items: THIRD_PARTIES.fromServer.map((p) => `${p.name} (to ${p.purpose}): receives ${p.receives}.`),
      },
      {
        id: 'third-parties-optional',
        heading: 'Optional services',
        paragraphs: ['These are used only if the operator of this deployment has switched them on:'],
        items: THIRD_PARTIES.optional.map((p) => `${p.name} (to ${p.purpose}): ${p.receives}.`),
      },
      analyticsSection,
      {
        id: 'retention',
        heading: 'Keeping and deleting data',
        paragraphs: [
          'Live reports fade with age and stop being shown once they expire. The operator has not set retention periods for other stored records, and there is currently no self-service button to delete an account or community content. Signing out removes your session from your device; deleting an account or its records requires a request to the operator.',
        ],
      },
      {
        id: 'choices',
        heading: 'Your choices',
        items: [
          'Plan routes and read alerts without creating an account.',
          'Sign out at any time from the Account screen.',
          'Clear your browser data to remove everything stored on your device.',
          'Install or uninstall the app as you prefer; offline copies live in your browser.',
          ...(analyticsEnabled ? ['Decline analytics, or change your mind later, from "Analytics settings" in the footer.'] : []),
        ],
      },
      {
        id: 'contact',
        heading: 'Contact',
        paragraphs: [contactParagraph],
      },
    ],
  };
}
