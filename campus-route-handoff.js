const query = new URLSearchParams(location.search);
const routeFrom = query.get('routeFrom')?.trim() || '';
const routeTo = query.get('routeTo')?.trim() || '';
const routeFromLabel = query.get('routeFromLabel')?.trim() || routeFrom;
const routeToLabel = query.get('routeToLabel')?.trim() || routeTo;
const parsedGap = Number(query.get('availableMinutes'));
const availableMinutes = query.has('availableMinutes') && Number.isFinite(parsedGap) && parsedGap >= 0
  ? parsedGap
  : null;

if (routeFrom || routeTo) {
  const banner = document.createElement('section');
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.style.cssText = 'position:fixed;z-index:80;top:calc(env(safe-area-inset-top,0px) + 66px);left:12px;right:12px;margin:0 auto;width:min(500px,calc(100vw - 24px));padding:12px 14px;border:1px solid #ffffff36;border-radius:14px;background:rgba(16,20,28,.96);box-shadow:0 10px 32px #0009;color:#f7f8fc;font:13px/1.45 system-ui,sans-serif;backdrop-filter:blur(14px)';
  const heading = document.createElement('div');
  heading.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:750';
  const title = document.createElement('span');
  title.textContent = 'Class-to-class walking route';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Dismiss route status');
  close.style.cssText = 'flex:none;width:30px;height:30px;border:1px solid #ffffff36;border-radius:9px;background:#ffffff12;color:white;font-size:20px;cursor:pointer';
  close.addEventListener('click', () => banner.remove());
  heading.append(title, close);
  const message = document.createElement('div');
  message.style.cssText = 'margin-top:5px;color:#d4d9e3';
  message.textContent = routeFrom && routeTo
    ? `${routeFromLabel} → ${routeToLabel} · preparing outdoor walking directions…`
    : `Route to ${routeToLabel} · choose your starting point on the map.`;
  banner.append(heading, message);
  document.body.append(banner);

  const normalize = value => String(value || '').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

  function findBuilding(map, requested) {
    const name = normalize(requested);
    if (!name) return null;
    const named = (map.buildings || []).filter(building => building?.n && building.cat !== 'canopy');
    const exact = named.filter(building => normalize(building.n) === name);
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null;
    const contained = named.filter(building => {
      const candidate = normalize(building.n);
      return candidate.includes(name) || name.includes(candidate);
    });
    return contained.length === 1 ? contained[0] : null;
  }

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function prepareRoute() {
    for (let attempt = 0; attempt < 1800; attempt++) {
      const map = window.__campus;
      if (map?.running && map.navGraph && map.buildings?.length) {
        const start = routeFrom ? findBuilding(map, routeFrom) : null;
        const end = routeTo ? findBuilding(map, routeTo) : null;
        if (routeFrom && !start && routeTo && !end) {
          map.setNavStage('start');
          message.textContent = `Could not match “${routeFrom}” or “${routeTo}” to a map building. Tap the start and destination buildings on the map to set your walking route.`;
          return;
        }
        if (start && end) {
          map.routeMode = 'walk';
          map.routeBetweenBuildings(start, end);
          if (map.routeResult) {
            const distance = map.routeResult.distM >= 1000
              ? `${(map.routeResult.distM / 1000).toFixed(1)} km`
              : `${Math.round(map.routeResult.distM)} m`;
            const minutes = Math.max(1, Math.round(map.routeResult.durSec / 60));
            const gapNote = availableMinutes === null ? '' : (() => {
              const spare = availableMinutes - map.routeResult.durSec / 60;
              return ` · ${availableMinutes} min between classes (${spare >= 0 ? `about ${Math.floor(spare)} min spare` : `about ${Math.ceil(Math.abs(spare))} min tighter than the gap`})`;
            })();
            const midpointX = (map.navStart.x + map.navEnd.x) / 2;
            const midpointZ = (map.navStart.z + map.navEnd.z) / 2;
            const span = Math.hypot(map.navStart.x - map.navEnd.x, map.navStart.z - map.navEnd.z);
            map.flyToPoint(midpointX, midpointZ, Math.max(420, Math.min(1250, span * 0.8)));
            message.textContent = `Walking route ready: ${start.n} → ${end.n} · about ${distance} and ${minutes} min${gapNote}. Choose “Walk it” in the navigation panel to start guidance. Times are estimates.`;
          } else {
            message.textContent = `Found ${start.n} and ${end.n}, but no walking path connected them. In the Navigation panel, tap A or B, then select nearby points on the map to try another outdoor route.`;
          }
          return;
        }
        if (start) {
          map.setNavFromBuilding(start, 'start');
          message.textContent = `Start set to ${start.n}. Tap the destination building on the map to finish this walking route.`;
          return;
        }
        if (end) {
          map.setNavFromBuilding(end, 'end');
          message.textContent = `Destination set to ${end.n}. Tap your starting building on the map to finish this walking route.`;
          return;
        }
      }
      await sleep(100);
    }
    message.textContent = 'The campus map is still loading. You can tap Route, then choose the start and destination buildings on the map.';
  }

  prepareRoute().catch(error => {
    console.error('Could not prepare the class walking route:', error);
    message.textContent = 'Could not prepare the walking route. Tap Route and choose the buildings on the map instead.';
  });
}
