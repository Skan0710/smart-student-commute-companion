/*
 * Sets the saved theme before anything is drawn, so a reload never flashes the
 * other one. It is a file of its own because the security policy allows no inline
 * scripts. Keep it in step with applyTheme() in src/utils/uiPreferences.js.
 */
(function () {
  var theme = 'light';
  try {
    theme = JSON.parse(window.localStorage.getItem('smart_commute_theme_preference')) || 'light';
  } catch (error) {
    // Nothing saved, or storage is closed to us: light is the default
  }
  var dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var root = document.documentElement;
  if (dark) {
    root.classList.add('dark');
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute('content', '#151312');
  }
  root.style.colorScheme = dark ? 'dark' : 'light';
})();
