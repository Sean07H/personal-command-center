import { writePersistentBackup } from './storage.js';

const WORKSPACE_KEY = 'ccos-v1';
const MAX_RECENT = 20;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const makeId = () => `place-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function readWorkspace() {
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

let parkingMarkerPoint = readPlaces().parkingPin;

function saveField(field, value) {
  const workspace = readWorkspace();
  workspace[field] = value;
  const serialized = JSON.stringify(workspace);
  try {
    localStorage.setItem(WORKSPACE_KEY, serialized);
    if (field === 'parkingPin') parkingMarkerPoint = value;
    writePersistentBackup(WORKSPACE_KEY, serialized);
    return true;
  } catch (error) {
    console.warn('Could not save campus shortcut data:', error);
    return false;
  }
}

function readPlaces() {
  const workspace = readWorkspace();
  return {
    savedPlaces: Array.isArray(workspace.savedPlaces) ? workspace.savedPlaces.filter(item => item && typeof item.name === 'string' && Number.isFinite(item.x) && Number.isFinite(item.z)) : [],
    recentRoutes: Array.isArray(workspace.recentRoutes) ? workspace.recentRoutes.filter(item => item?.start && item?.end && Number.isFinite(item.start.x) && Number.isFinite(item.start.z) && Number.isFinite(item.end.x) && Number.isFinite(item.end.z)) : [],
    parkingPin: workspace.parkingPin && Number.isFinite(workspace.parkingPin.x) && Number.isFinite(workspace.parkingPin.z) ? workspace.parkingPin : null,
  };
}

const root = document.createElement('div');
root.id = 'campusShortcutsRoot';
root.innerHTML = `
  <button type="button" class="cc-shortcut-toggle" aria-expanded="false" aria-controls="cc-shortcut-panel">★ Places</button>
  <aside id="cc-shortcut-panel" class="cc-shortcut-panel" hidden aria-label="Saved places and recent routes">
    <div class="cc-shortcut-heading"><div><b>My campus shortcuts</b><small>Saved on this device</small></div><button type="button" class="cc-shortcut-close" data-shortcut-close aria-label="Close shortcuts">×</button></div>
    <div class="cc-shortcut-tabs" role="tablist"><button type="button" class="active" data-shortcut-tab="places" role="tab" aria-selected="true">Places</button><button type="button" data-shortcut-tab="routes" role="tab" aria-selected="false">Recent routes</button></div>
    <div class="cc-shortcut-status" role="status" aria-live="polite"></div>
    <div class="cc-shortcut-list"></div>
    <div class="cc-shortcut-actions"><button type="button" class="cc-shortcut-secondary" data-save-selected>Save selected building</button><button type="button" class="cc-shortcut-primary" data-drop-parking>Drop parking pin</button></div>
  </aside>
  <div class="cc-parking-marker" hidden aria-label="Saved parking pin" title="Saved parking pin">P</div>`;
document.body.append(root);

const toggleButton = root.querySelector('.cc-shortcut-toggle');
const panel = root.querySelector('.cc-shortcut-panel');
const list = root.querySelector('.cc-shortcut-list');
const status = root.querySelector('.cc-shortcut-status');
const marker = root.querySelector('.cc-parking-marker');
let activeTab = 'places';
let parkingMode = false;
let attachedMap = null;

function setStatus(text, kind = '') {
  status.textContent = text;
  status.className = `cc-shortcut-status ${kind}`.trim();
}

function updateToggleLabel() {
  toggleButton.textContent = parkingMode ? '📍 Tap map to pin' : '★ Places';
  toggleButton.title = parkingMode ? 'Tap a spot on the map, or press here to cancel' : 'Open saved campus places and recent routes';
}

function openPanel(open = true) {
  panel.hidden = !open;
  toggleButton.setAttribute('aria-expanded', String(open));
  if (open) renderPanel();
}

function buildingPoint(map, item) {
  if (item.kind === 'building' && item.buildingName) {
    const building = (map.buildings || []).find(candidate => candidate.n === item.buildingName);
    if (building) return map.buildingPoint(building);
  }
  return { x: item.x, z: item.z, label: item.name };
}

function goTo(item) {
  const map = window.__campus;
  if (!map?.running) return;
  const point = buildingPoint(map, item);
  if (item.kind === 'building' && item.buildingName) {
    const building = (map.buildings || []).find(candidate => candidate.n === item.buildingName);
    if (building) map.select(building);
  }
  map.flyToPoint(point.x, point.z, 260);
  setStatus(`Centered on ${item.name}.`, 'success');
}

function routeFromPoint(item) {
  const map = window.__campus;
  if (!map?.running) return;
  const point = buildingPoint(map, item);
  map.clearRoute();
  map.navStart = { x: point.x, z: point.z, label: item.name };
  map.navEnd = null;
  map.setNavStage('end');
  setStatus(`Start set to ${item.name}. Tap a destination on the map.`, 'success');
}

function routeToPoint(item) {
  const map = window.__campus;
  if (!map?.running) return;
  const point = buildingPoint(map, item);
  map.clearRoute();
  map.navEnd = { x: point.x, z: point.z, label: item.name };
  map.navStart = null;
  map.setNavStage('start');
  setStatus(`Destination set to ${item.name}. Tap a starting point on the map.`, 'success');
}

function renderPanel() {
  const { savedPlaces, recentRoutes, parkingPin } = readPlaces();
  const map = window.__campus;
  const selected = map?.selected;
  const saveSelected = root.querySelector('[data-save-selected]');
  saveSelected.disabled = !selected?.n;
  saveSelected.title = selected?.n ? `Save ${selected.n}` : 'Tap a building on the map first';
  root.querySelector('[data-drop-parking]').textContent = parkingMode ? 'Cancel parking pin' : parkingPin ? 'Replace parking pin' : 'Drop parking pin';

  if (activeTab === 'places') {
    const cards = [];
    if (parkingPin) cards.push(`<article class="cc-shortcut-item cc-parking-item"><div class="cc-shortcut-item-main"><b>🅿️ ${escapeHTML(parkingPin.name || 'Parking pin')}</b><small>Saved parking location</small></div><div class="cc-shortcut-item-actions"><button data-place-action="go-parking">Go</button><button data-place-action="from-parking">Route from</button><button data-place-action="to-parking">Route to</button><button class="cc-shortcut-remove" data-place-action="clear-parking" aria-label="Remove parking pin">×</button></div></article>`);
    for (const item of savedPlaces) cards.push(`<article class="cc-shortcut-item"><div class="cc-shortcut-item-main"><b>${escapeHTML(item.name)}</b><small>${escapeHTML(item.buildingName || 'Dropped map pin')}</small></div><div class="cc-shortcut-item-actions"><button data-place-action="go" data-place-id="${escapeHTML(item.id)}">Go</button><button data-place-action="from" data-place-id="${escapeHTML(item.id)}">Route from</button><button data-place-action="to" data-place-id="${escapeHTML(item.id)}">Route to</button><button class="cc-shortcut-remove" data-place-action="delete" data-place-id="${escapeHTML(item.id)}" aria-label="Remove ${escapeHTML(item.name)}">×</button></div></article>`);
    list.innerHTML = cards.join('') || '<div class="cc-shortcut-empty">To save a building, close this panel, tap the building, then reopen Places. You can also drop a parking pin.</div>';
  } else {
    list.innerHTML = recentRoutes.length ? recentRoutes.map(item => {
      const distance = Number(item.distanceM) >= 1000 ? `${(Number(item.distanceM) / 1000).toFixed(1)} km` : `${Math.round(Number(item.distanceM) || 0)} m`;
      const minutes = Math.max(1, Math.round((Number(item.durationSec) || 0) / 60));
      const date = item.createdAt && Number.isFinite(Date.parse(item.createdAt)) ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(item.createdAt)) : '';
      return `<article class="cc-shortcut-item"><div class="cc-shortcut-item-main"><b>${escapeHTML(item.start.label)} → ${escapeHTML(item.end.label)}</b><small>${item.mode === 'drive' ? 'Drive' : 'Walk'} · ${distance} · about ${minutes} min${date ? ` · ${escapeHTML(date)}` : ''}</small></div><div class="cc-shortcut-item-actions"><button data-route-action="repeat" data-route-id="${escapeHTML(item.id)}">Repeat</button><button data-route-action="reverse" data-route-id="${escapeHTML(item.id)}">Reverse</button><button class="cc-shortcut-remove" data-route-action="delete" data-route-id="${escapeHTML(item.id)}" aria-label="Remove this recent route">×</button></div></article>`;
    }).join('') : '<div class="cc-shortcut-empty">Completed walking and driving routes will appear here so you can repeat them.</div>';
  }
  if (parkingMode) setStatus('Parking pin mode: tap the spot where you parked on the map.');
}

function setTab(tab) {
  activeTab = tab;
  root.querySelectorAll('[data-shortcut-tab]').forEach(button => {
    const selected = button.dataset.shortcutTab === tab;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', String(selected));
  });
  renderPanel();
}

function saveSelectedBuilding() {
  const map = window.__campus;
  const building = map?.selected;
  if (!building?.n) {
    setStatus('Tap a named building on the map first.');
    return;
  }
  const point = map.buildingPoint(building);
  const suggested = building.n.slice(0, 80);
  const name = prompt('Name this saved place', suggested)?.trim().slice(0, 80);
  if (!name) return;
  const { savedPlaces } = readPlaces();
  if (savedPlaces.some(item => item.name.toLowerCase() === name.toLowerCase()) && !confirm('A saved place already has that name. Save another copy?')) return;
  savedPlaces.unshift({ id: makeId(), name, kind: 'building', buildingName: building.n, x: point.x, z: point.z, createdAt: new Date().toISOString() });
  if (saveField('savedPlaces', savedPlaces.slice(0, 100))) setStatus(`${name} saved on this device.`, 'success');
  else setStatus('Could not save this place. Check available device storage.');
  renderPanel();
}

function handleParkingClick(event) {
  if (!parkingMode || !attachedMap || event.target !== attachedMap.renderer.domElement) return;
  const down = attachedMap.down;
  if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) >= 8 || performance.now() - down.t >= 600) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  attachedMap.dragging = false;
  attachedMap.lookId = -1;
  const point = attachedMap.groundPoint(event.clientX, event.clientY);
  if (!point) {
    setStatus('Could not place a pin there. Try a visible spot on the map.');
    return;
  }
  const { parkingPin } = readPlaces();
  if (parkingPin && !confirm('Replace your current parking pin with this spot?')) {
    parkingMode = false;
    attachedMap.renderer.domElement.style.cursor = '';
    updateToggleLabel();
    openPanel(true);
    setStatus('Parking pin placement cancelled.');
    return;
  }
  const item = { id: makeId(), name: 'My parking spot', kind: 'pin', x: point.x, z: point.z, createdAt: new Date().toISOString() };
  if (!saveField('parkingPin', item)) {
    setStatus('Could not save the parking pin. Check available device storage.');
    return;
  }
  parkingMode = false;
  attachedMap.renderer.domElement.style.cursor = '';
  updateToggleLabel();
  attachedMap.select(null);
  attachedMap.flyToPoint(point.x, point.z, 190);
  setStatus('Parking pin saved. Use Go to return here or Route from to start directions.', 'success');
  openPanel(true);
}

function pointForParkingAction(action) {
  const { parkingPin } = readPlaces();
  if (!parkingPin || !attachedMap) return;
  if (action === 'go-parking') goTo(parkingPin);
  if (action === 'from-parking') routeFromPoint(parkingPin);
  if (action === 'to-parking') routeToPoint(parkingPin);
  if (action === 'clear-parking' && confirm('Remove the saved parking pin?')) {
    saveField('parkingPin', null);
    setStatus('Parking pin removed.');
    renderPanel();
  }
}

function playRecentRoute(item, reverse = false) {
  const map = window.__campus;
  if (!map?.running) return;
  const start = reverse ? item.end : item.start;
  const end = reverse ? item.start : item.end;
  map.routeBetweenPoints({ x: start.x, z: start.z, label: start.label }, { x: end.x, z: end.z, label: end.label }, item.mode || 'walk');
  const midX = (start.x + end.x) / 2;
  const midZ = (start.z + end.z) / 2;
  map.flyToPoint(midX, midZ, Math.max(420, Math.min(1250, Math.hypot(end.x - start.x, end.z - start.z) * 0.8)));
  openPanel(false);
}

function recordRoute(map, nav) {
  const route = map.routeResult;
  if (!route || !nav?.start?.label || !nav?.end?.label || !Number.isFinite(nav.start.x) || !Number.isFinite(nav.end.x)) return;
  if (map.__lastShortcutRoute === route) return;
  map.__lastShortcutRoute = route;
  const { recentRoutes } = readPlaces();
  const item = {
    id: makeId(),
    start: { label: String(nav.start.label).slice(0, 120), x: nav.start.x, z: nav.start.z },
    end: { label: String(nav.end.label).slice(0, 120), x: nav.end.x, z: nav.end.z },
    mode: nav.mode === 'drive' ? 'drive' : 'walk',
    distanceM: Number(route.distM) || 0,
    durationSec: Number(route.durSec) || 0,
    createdAt: new Date().toISOString(),
  };
  const updated = [item, ...recentRoutes.filter(old => !(old.start.label === item.start.label && old.end.label === item.end.label && old.mode === item.mode))].slice(0, MAX_RECENT);
  saveField('recentRoutes', updated);
  if (activeTab === 'routes' && !panel.hidden) renderPanel();
}

function multiplyMatrix(elements, vector) {
  const [x, y, z, w] = vector;
  return [
    elements[0] * x + elements[4] * y + elements[8] * z + elements[12] * w,
    elements[1] * x + elements[5] * y + elements[9] * z + elements[13] * w,
    elements[2] * x + elements[6] * y + elements[10] * z + elements[14] * w,
    elements[3] * x + elements[7] * y + elements[11] * z + elements[15] * w,
  ];
}

function updateParkingMarker() {
  const parkingPin = parkingMarkerPoint;
  const map = window.__campus;
  if (!parkingPin || !map?.running || !map.renderer?.domElement || !map.camera || !map.terrain) {
    marker.hidden = true;
    requestAnimationFrame(updateParkingMarker);
    return;
  }
  try {
    map.camera.updateMatrixWorld(true);
    const height = map.terrain.hAt(parkingPin.x, parkingPin.z) + 8;
    const view = multiplyMatrix(map.camera.matrixWorldInverse.elements, [parkingPin.x, height, parkingPin.z, 1]);
    const clip = multiplyMatrix(map.camera.projectionMatrix.elements, view);
    const rect = map.renderer.domElement.getBoundingClientRect();
    if (clip[3] <= 0) marker.hidden = true;
    else {
      const x = clip[0] / clip[3];
      const y = clip[1] / clip[3];
      marker.hidden = x < -1.15 || x > 1.15 || y < -1.15 || y > 1.15;
      if (!marker.hidden) {
        marker.style.left = `${rect.left + (x + 1) * rect.width / 2}px`;
        marker.style.top = `${rect.top + (1 - y) * rect.height / 2}px`;
      }
    }
  } catch {
    marker.hidden = true;
  }
  requestAnimationFrame(updateParkingMarker);
}

root.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button === toggleButton) {
    if (parkingMode) {
      parkingMode = false;
      if (attachedMap?.renderer?.domElement) attachedMap.renderer.domElement.style.cursor = '';
      updateToggleLabel();
      openPanel(true);
      setStatus('Parking pin placement cancelled.');
      return;
    }
    openPanel(panel.hidden);
    return;
  }
  if (button.matches('[data-shortcut-close]')) return openPanel(false);
  if (button.matches('[data-shortcut-tab]')) return setTab(button.dataset.shortcutTab);
  if (button.matches('[data-save-selected]')) return saveSelectedBuilding();
  if (button.matches('[data-drop-parking]')) {
    if (!attachedMap?.renderer?.domElement) return setStatus('The map is still loading. Try again in a moment.');
    parkingMode = true;
    attachedMap.renderer.domElement.style.cursor = 'crosshair';
    updateToggleLabel();
    openPanel(false);
    return;
  }
  const action = button.dataset.placeAction;
  if (action?.endsWith('parking')) return pointForParkingAction(action);
  if (action === 'delete') {
    const { savedPlaces } = readPlaces();
    const item = savedPlaces.find(place => place.id === button.dataset.placeId);
    if (item && confirm(`Remove “${item.name}” from saved places?`)) {
      saveField('savedPlaces', savedPlaces.filter(place => place.id !== item.id));
      renderPanel();
    }
    return;
  }
  if (['go', 'from', 'to'].includes(action)) {
    const item = readPlaces().savedPlaces.find(place => place.id === button.dataset.placeId);
    if (item) ({ go: goTo, from: routeFromPoint, to: routeToPoint })[action](item);
    return;
  }
  if (button.matches('[data-route-action]')) {
    const { recentRoutes } = readPlaces();
    const item = recentRoutes.find(route => route.id === button.dataset.routeId);
    if (button.dataset.routeAction === 'delete' && item) {
      saveField('recentRoutes', recentRoutes.filter(route => route.id !== item.id));
      return renderPanel();
    }
    if (item) playRecentRoute(item, button.dataset.routeAction === 'reverse');
  }
});
const captureMap = () => {
  const map = window.__campus;
  if (!map?.running || map.__shortcutsAttached) return false;
  map.__shortcutsAttached = true;
  attachedMap = map;
  map.renderer.domElement.addEventListener('pointerup', handleParkingClick, true);
  const previousOnNav = map.hooks?.onNav;
  const previousOnSelect = map.hooks?.onSelect;
  if (map.hooks) {
    map.hooks.onNav = nav => {
      previousOnNav?.(nav);
      recordRoute(map, nav);
    };
    map.hooks.onSelect = building => {
      previousOnSelect?.(building);
      if (!panel.hidden) renderPanel();
    };
  }
  if (map.routeResult) recordRoute(map, { start: map.navStart, end: map.navEnd, mode: map.routeMode });
  return true;
};

(async () => {
  for (let attempt = 0; attempt < 1800; attempt++) {
    if (captureMap()) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  updateParkingMarker();
})();

root.querySelector('[data-shortcut-tab="places"]').setAttribute('aria-selected', 'true');
