// Loaded in <head>, before the page draws, so it never flashes the wrong theme,
// or a panel that was folded away on the last visit.
// A choice made with the toggle wins; otherwise the page follows the computer's setting.
// (The CSP allows no inline scripts, hence a file of its own.)
try {
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('panel') === 'folded') document.documentElement.dataset.panel = 'folded';
} catch { /* storage is optional */ }
