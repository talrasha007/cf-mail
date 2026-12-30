// Apply the saved scheme before the first paint without an inline script.
try {
  const theme = localStorage.getItem('cfmail:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // With storage disabled, start with the system color scheme.
}
