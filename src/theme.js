// Loaded in <head>, before the page draws, so it never flashes the wrong theme.
// A choice made with the toggle wins; otherwise the page follows the computer's setting.
// (The CSP allows no inline scripts, hence a file of its own.)
try {
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch { /* storage is optional */ }
