/**
 * Static first paint for "/": the same markup is prerendered into dist/index.html
 * and used as the Suspense fallback. Students see only the page colour, and a
 * spinner if loading drags on, so no other page flashes up on a reload. The
 * heading stays in the page, out of sight, for crawlers and screen readers.
 */
export const HOME_SHELL_HTML = `<main id="main-content" class="home-shell">
  <div class="sr-only">
    <h1>Smart Student Commute Companion</h1>
    <p>Plan your Mumbai and Navi Mumbai commute, keep your timetable and coordinate rides with classmates.</p>
  </div>
  <div class="home-shell-spinner" aria-hidden="true"></div>
</main>`;
