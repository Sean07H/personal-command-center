window.__CC_BOOTED__ = false;

window.__ccShowBootError = message => {
  const box = document.getElementById('bootError');
  if (!box) return;
  box.textContent = `Command Center did not start. ${message} Check that app.js and its imported files (dates.js, research-view.js, settings-view.js, integrations-view.js, weather-view.js, recurrence.js, and storage.js) are present, then refresh. Your saved browser data has not been erased.`;
  box.style.display = 'block';
};

function describeStartupError(event) {
  const target = event.target;
  const failedResource = target && target !== window
    ? target.src || target.href || target.currentSrc || ''
    : '';
  if (failedResource) {
    try {
      const path = new URL(failedResource, location.href).pathname;
      return `Could not load startup resource: ${path}.`;
    } catch {
      return `Could not load a startup resource: ${failedResource}.`;
    }
  }
  if (event.message && event.message !== 'Script error.') return event.message;
  if (event.filename) {
    const locationHint = `${event.filename}${event.lineno ? `:${event.lineno}` : ''}`;
    return `A startup script failed at ${locationHint}.`;
  }
  return 'A startup script failed to load. Check your connection and the deployed file paths.';
}

window.addEventListener('error', event => {
  if (!window.__CC_BOOTED__) window.__ccShowBootError(describeStartupError(event));
}, true);

window.addEventListener('unhandledrejection', event => {
  if (!window.__CC_BOOTED__) {
    const reason = event.reason;
    window.__ccShowBootError(reason?.message || String(reason || 'A startup promise failed.'));
  }
});

window.addEventListener('load', () => setTimeout(() => {
  if (!window.__CC_BOOTED__) {
    window.__ccShowBootError('The app script did not finish starting. If you recently updated the site, close and reopen the Home Screen app or clear its website data.');
  }
}, 8000));

import('./app.js').catch(error => {
  const detail = error?.message || 'The app module could not be loaded.';
  window.__ccShowBootError(`${error?.name ? `${error.name}: ` : ''}${detail}`);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
