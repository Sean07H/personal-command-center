import * as WebPush from '@portable/web-push';
import { isDueInWindow, zonedWallTimeEpoch } from './push_rules.js';
import { dispatchReminderRules } from './reminder_rules.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const from64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(s).length % 4) % 4)), c => c.charCodeAt(0));
const to64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

async function encryptionKey(env) {
  if (!env.WEATHER_ENCRYPTION_KEY || env.WEATHER_ENCRYPTION_KEY.length < 32) throw new Error('Weather encryption is not configured.');
  const material = await crypto.subtle.digest('SHA-256', enc.encode(env.WEATHER_ENCRYPTION_KEY));
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function seal(value, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(env), enc.encode(JSON.stringify(value)));
  return `v1.${to64(iv)}.${to64(cipher)}`;
}
async function openSeal(value, env) {
  const [version, iv, cipher] = String(value || '').split('.');
  if (version !== 'v1' || !iv || !cipher) throw new Error('Stored weather alert data is invalid.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(iv) }, await encryptionKey(env), from64(cipher));
  return JSON.parse(dec.decode(plain));
}
async function digest(value) { return to64(await crypto.subtle.digest('SHA-256', enc.encode(value))); }
function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', Vary: 'Origin' } });
}
async function readJson(request, max = 12000) {
  const text = await request.text();
  if (text.length > max) throw new Error('Weather request is too large.');
  try { return text ? JSON.parse(text) : {}; } catch { throw new Error('Invalid JSON request.'); }
}
function safeEndpoint(value) {
  try {
    const u = new URL(String(value || ''));
    const host = u.hostname.toLowerCase();
    const trusted = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') && trusted.some(d => host === d || host.endsWith(`.${d}`)) ? u.href : '';
  } catch { return ''; }
}
function validateSubscription(value) {
  const endpoint = safeEndpoint(value?.endpoint);
  const p256dh = String(value?.keys?.p256dh || ''), auth = String(value?.keys?.auth || '');
  if (!endpoint || p256dh.length < 40 || p256dh.length > 200 || auth.length < 16 || auth.length > 100) throw new Error('The browser returned an invalid push subscription.');
  return { endpoint, expirationTime: value.expirationTime ?? null, keys: { p256dh, auth } };
}
function validateLocation(value) {
  let lat = Number(value?.latitude), lon = Number(value?.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) throw new Error('Choose a valid device location first.');
  lat = Math.round(lat * 1000) / 1000; lon = Math.round(lon * 1000) / 1000;
  let timezone = String(value?.timezone || 'UTC').slice(0, 80);
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); } catch { timezone = 'UTC'; }
  return { latitude: lat, longitude: lon, label: String(value?.label || 'Current location').slice(0, 80), timezone };
}
function validatePreferences(value = {}) {
  const time = String(value.morningTime || '07:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Morning alert time must use 24-hour HH:MM format.');
  let threshold = Number(value.rainThreshold ?? 60);
  if (!Number.isInteger(threshold) || threshold < 30 || threshold > 90) throw new Error('Rain threshold must be between 30 and 90 percent.');
  return { rain: value.rain !== false, severe: value.severe !== false, daily: value.daily !== false, morningTime: time, rainThreshold: threshold };
}
function validateReminderPreferences(value = {}) {
  const briefingTime = String(value.briefingTime || '07:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(briefingTime)) throw new Error('Briefing time must use 24-hour HH:MM format.');
  return { taskDue: value.taskDue !== false, eventSoon: value.eventSoon !== false, briefing: value.briefing === true, briefingTime };
}
function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)); }
function validateReminderSnapshot(value = {}) {
  let timezone = String(value.timezone || 'UTC').slice(0, 80);
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); } catch { timezone = 'UTC'; }
  const tasks = Array.isArray(value.tasks) ? value.tasks.slice(0, 80).flatMap(t => {
    if (!t || !String(t.id || '').trim() || !String(t.title || '').trim() || !validDate(t.due) || t.done) return [];
    const dueTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t.dueTime || '')) ? String(t.dueTime) : '';
    return [{ id: String(t.id).slice(0, 100), title: String(t.title).replace(/\s+/g, ' ').slice(0, 140), due: String(t.due), dueTime, priority: ['urgent','high','normal','low'].includes(t.priority) ? t.priority : 'normal', done: false }];
  }) : [];
  const events = Array.isArray(value.events) ? value.events.slice(0, 120).flatMap(e => {
    if (!e || e.recurring || !String(e.id || '').trim() || !String(e.title || '').trim() || !validDate(e.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(e.time || ''))) return [];
    return [{ id: String(e.id).slice(0, 100), title: String(e.title).replace(/\s+/g, ' ').slice(0, 140), date: String(e.date), time: String(e.time), end: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(e.end || '')) ? String(e.end) : '', recurring: false }];
  }) : [];
  return { timezone, tasks, events, syncedAt: new Date().toISOString() };
}
async function requireWeatherStore(env) {
  if (!env.RESEARCH_DB) throw new Error('Bind RESEARCH_DB and apply weather_schema.sql first.');
  if (!env.WEATHER_ENCRYPTION_KEY || env.WEATHER_ENCRYPTION_KEY.length < 32) throw new Error('Add WEATHER_ENCRYPTION_KEY as a Worker secret (32+ characters).');
  try {
    await env.RESEARCH_DB.prepare('SELECT id FROM weather_push_subscriptions LIMIT 1').first();
    await env.RESEARCH_DB.prepare('SELECT id FROM weather_vapid_keys LIMIT 1').first();
  } catch { throw new Error('Apply weather_schema.sql to the RESEARCH_DB database first.'); }
}
async function getVapid(env) {
  await requireWeatherStore(env);
  let row = await env.RESEARCH_DB.prepare("SELECT payload_enc FROM weather_vapid_keys WHERE id='default'").first();
  if (!row) {
    const keys = await WebPush.generateVapidKeys();
    await env.RESEARCH_DB.prepare("INSERT OR IGNORE INTO weather_vapid_keys (id,payload_enc,created_at) VALUES ('default',?,?)").bind(await seal(keys, env), new Date().toISOString()).run();
    row = await env.RESEARCH_DB.prepare("SELECT payload_enc FROM weather_vapid_keys WHERE id='default'").first();
  }
  if (!row?.payload_enc) throw new Error('Could not initialize encrypted Web Push keys.');
  return { ...(await openSeal(row.payload_enc, env)), subject: env.APP_ORIGIN || 'https://example.invalid' };
}
async function storeSubscription(body, env) {
  await requireWeatherStore(env);
  const subscription = validateSubscription(body.subscription), location = validateLocation(body.location), preferences = validatePreferences(body.preferences);
  const id = await digest(subscription.endpoint), old = await env.RESEARCH_DB.prepare('SELECT payload_enc,created_at FROM weather_push_subscriptions WHERE id=?').bind(id).first();
  let prior = {};
  if (old?.payload_enc) try { prior = await openSeal(old.payload_enc, env); } catch {}
  const payload = { ...prior, subscription, location, preferences, state: prior.state || { lastRainKey: '', lastMorningDate: '', sentSevere: [] } };
  const now = new Date().toISOString(), encrypted = await seal(payload, env);
  await env.RESEARCH_DB.prepare('INSERT INTO weather_push_subscriptions (id,payload_enc,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload_enc=excluded.payload_enc,updated_at=excluded.updated_at').bind(id, encrypted, old?.created_at || now, now).run();
  return { id, preferences };
}
async function storeReminderSnapshot(body, env) {
  await requireWeatherStore(env);
  const subscription = validateSubscription(body.subscription), preferences = validateReminderPreferences(body.preferences), snapshot = validateReminderSnapshot(body.snapshot);
  if (!preferences.taskDue && !preferences.eventSoon && !preferences.briefing) throw new Error('Turn on at least one background reminder type.');
  const id = await digest(subscription.endpoint), old = await env.RESEARCH_DB.prepare('SELECT payload_enc,created_at FROM weather_push_subscriptions WHERE id=?').bind(id).first();
  let prior = {};
  if (old?.payload_enc) try { prior = await openSeal(old.payload_enc, env); } catch {}
  const reminders = { enabled: true, preferences, snapshot, state: prior.reminders?.state || { sentTasks: [], sentEvents: [], lastBriefingDate: '' } };
  const payload = { ...prior, subscription, reminders };
  const now = new Date().toISOString();
  await env.RESEARCH_DB.prepare('INSERT INTO weather_push_subscriptions (id,payload_enc,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload_enc=excluded.payload_enc,updated_at=excluded.updated_at').bind(id, await seal(payload, env), old?.created_at || now, now).run();
  return { id, preferences, taskCount: snapshot.tasks.length, eventCount: snapshot.events.length };
}
async function subscriptionFor(endpoint, env) {
  await requireWeatherStore(env);
  const safe = safeEndpoint(endpoint);
  if (!safe) throw new Error('The browser push endpoint is invalid.');
  const id = await digest(safe), row = await env.RESEARCH_DB.prepare('SELECT id,payload_enc FROM weather_push_subscriptions WHERE id=?').bind(id).first();
  if (!row) return null;
  return { id, row, data: await openSeal(row.payload_enc, env) };
}
async function sendPush(subscription, env, message) {
  const result = await WebPush.send({ subscription, payload: JSON.stringify(message), vapid: await getVapid(env), ttl: 3600, urgency: message.urgency || 'normal' });
  return result.kind === 'sent' ? 'sent' : 'gone';
}
export async function handleWeather(request, env, origin, path) {
  if (!path.startsWith('/api/weather/') && !path.startsWith('/api/reminders/')) return null;
  try {
    if (path === '/api/weather/config' && request.method === 'GET') {
      let configured = false, publicKey = '';
      try { await requireWeatherStore(env); const keys = await getVapid(env); configured = true; publicKey = keys.publicKey; } catch {}
      return json({ ok: true, configured, publicKey, setup: configured ? '' : 'Weather push backend setup is incomplete; see README.' }, 200, origin);
    }
    if (path === '/api/weather/push/subscribe' && request.method === 'POST') {
      const body = await readJson(request), result = await storeSubscription(body, env);
      return json({ ok: true, id: result.id, preferences: result.preferences }, 200, origin);
    }
    if (path === '/api/weather/push/status' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      return json({ ok: true, subscribed: Boolean(found?.data.location), pushExists: Boolean(found), preferences: found?.data.location ? found.data.preferences || null : null, locationLabel: found?.data.location?.label || '' }, 200, origin);
    }
    if (path === '/api/weather/push/summary' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      if (!found?.data.location) return json({ ok: true, subscribed: false, forecast: null }, 200, origin);
      const data = await forecastFor(found.data.location), zone = data.timezone || found.data.location.timezone || 'UTC';
      const today = localClock(zone).date, dayIndex = Math.max(0, (data.daily?.time || []).indexOf(today));
      return json({ ok: true, subscribed: true, forecast: { date: today, high: data.daily?.temperature_2m_max?.[dayIndex] ?? null, low: data.daily?.temperature_2m_min?.[dayIndex] ?? null, rainProbability: data.daily?.precipitation_probability_max?.[dayIndex] ?? null, condition: weatherText(data.daily?.weather_code?.[dayIndex]) } }, 200, origin);
    }
    if (path === '/api/weather/push/preferences' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      if (!found?.data.location) return json({ error: 'No saved weather alert location was found.' }, 404, origin);
      found.data.preferences = validatePreferences(body.preferences);
      await dispatchAndSave({ id: found.id }, found.data, env);
      return json({ ok: true, preferences: found.data.preferences }, 200, origin);
    }
    if (path === '/api/weather/push/test' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      if (!found) return json({ error: 'No saved weather alert subscription was found.' }, 404, origin);
      const result = await sendPush(found.data.subscription, env, { title: 'Weather alerts are ready', body: 'This device can receive your selected weather alerts.', tag: 'weather-test', url: `${env.APP_ORIGIN}/?view=weather` });
      if (result === 'gone') { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(found.id).run(); return json({ error: 'The browser subscription expired. Subscribe again.' }, 410, origin); }
      return json({ ok: true }, 200, origin);
    }
    if (path === '/api/weather/push/unsubscribe' && request.method === 'POST') {
      const body = await readJson(request), safe = safeEndpoint(body.endpoint);
      if (!safe) throw new Error('The browser push endpoint is invalid.');
      await requireWeatherStore(env);
      const id = await digest(safe);
      const found = await env.RESEARCH_DB.prepare('SELECT id,payload_enc FROM weather_push_subscriptions WHERE id=?').bind(id).first();
      if (!found) return json({ ok: true, keepPush: false }, 200, origin);
      let prior = {}; try { prior = await openSeal(found.payload_enc, env); } catch {}
      delete prior.location; delete prior.preferences; delete prior.state;
      if (prior.reminders?.enabled) {
        const now = new Date().toISOString();
        await env.RESEARCH_DB.prepare('UPDATE weather_push_subscriptions SET payload_enc=?,updated_at=? WHERE id=?').bind(await seal(prior, env), now, id).run();
        return json({ ok: true, keepPush: true }, 200, origin);
      }
      await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(id).run();
      return json({ ok: true, keepPush: false }, 200, origin);
    }
    if (path === '/api/reminders/status' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      const reminders = found?.data.reminders;
      return json({ ok: true, enabled: Boolean(reminders?.enabled), preferences: reminders?.preferences || null, taskCount: reminders?.snapshot?.tasks?.length || 0, eventCount: reminders?.snapshot?.events?.length || 0 }, 200, origin);
    }
    if (path === '/api/reminders/sync' && request.method === 'POST') {
      const body = await readJson(request, 80000), result = await storeReminderSnapshot(body, env);
      return json({ ok: true, enabled: true, taskCount: result.taskCount, eventCount: result.eventCount }, 200, origin);
    }
    if (path === '/api/reminders/disable' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      if (!found?.data.reminders?.enabled) return json({ ok: true, keepPush: Boolean(found?.data.location) }, 200, origin);
      delete found.data.reminders;
      if (found.data.location) await dispatchAndSave(found, found.data, env);
      else await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(found.id).run();
      return json({ ok: true, keepPush: Boolean(found.data.location) }, 200, origin);
    }
    if (path === '/api/reminders/test' && request.method === 'POST') {
      const body = await readJson(request), found = await subscriptionFor(body.endpoint, env);
      if (!found?.data.reminders?.enabled) return json({ error: 'Background reminders are not enabled for this device.' }, 404, origin);
      const result = await sendPush(found.data.subscription, env, { title: 'Reminder alerts are ready', body: 'This device can receive task, event, and briefing pushes.', tag: 'reminders-test', url: `${env.APP_ORIGIN}/?view=weather` });
      if (result === 'gone') { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(found.id).run(); return json({ error: 'The browser subscription expired. Enable alerts again.' }, 410, origin); }
      return json({ ok: true }, 200, origin);
    }
    return json({ error: 'Weather or reminder endpoint not found or method not allowed.' }, 404, origin);
  } catch (error) {
    return json({ error: String(error.message || 'Weather service error').slice(0, 280) }, /not configured|Apply weather|Bind RESEARCH_DB|Add WEATHER/.test(String(error.message)) ? 503 : 400, origin);
  }
}
function localClock(timezone, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = type => parts.find(x => x.type === type)?.value || '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, hour: Number(get('hour')), minute: Number(get('minute')) };
}
function weatherText(code) {
  const c = Number(code);
  if (c === 0) return 'Clear'; if (c === 1) return 'Mostly clear'; if ([2,3].includes(c)) return 'Partly cloudy'; if ([45,48].includes(c)) return 'Fog';
  if ([51,53,55,56,57].includes(c)) return 'Drizzle'; if ([61,63,65,66,67,80,81,82].includes(c)) return 'Rain'; if ([71,73,75,77,85,86].includes(c)) return 'Snow'; if ([95,96,99].includes(c)) return 'Thunderstorms'; return 'Current conditions';
}
async function forecastFor(location) {
  const params = new URLSearchParams({ latitude: String(location.latitude), longitude: String(location.longitude), current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation', hourly: 'precipitation_probability,precipitation,temperature_2m,weather_code', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum', forecast_days: '3', timezone: 'auto', temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Open-Meteo returned ${response.status}`);
  return response.json();
}
async function activeNwsAlerts(location, env) {
  const url = new URL('https://api.weather.gov/alerts/active');
  url.searchParams.set('point', `${location.latitude},${location.longitude}`);
  const response = await fetch(url, { headers: { Accept: 'application/geo+json', 'User-Agent': `Personal Command Center (${env.APP_ORIGIN || 'https://example.invalid'})` } });
  if (!response.ok) return [];
  const data = await response.json(), now = Date.now();
  return (data.features || []).map(f => ({ id: String(f.id || f.properties?.id || ''), p: f.properties || {} })).filter(x => {
    const p = x.p, ends = Date.parse(p.ends || p.expires || '');
    return x.id && p.status === 'Actual' && p.messageType !== 'Cancel' && ['Severe', 'Extreme'].includes(p.severity) && ['Immediate', 'Expected'].includes(p.urgency) && (!ends || ends > now);
  });
}
async function dispatchAndSave(row, payload, env) {
  const now = new Date().toISOString();
  await env.RESEARCH_DB.prepare('UPDATE weather_push_subscriptions SET payload_enc=?,updated_at=? WHERE id=?').bind(await seal(payload, env), now, row.id).run();
}
export async function runCanvasApiExpirySweep(env) {
  if (!env.RESEARCH_DB || !env.WEATHER_ENCRYPTION_KEY || !env.APP_ORIGIN) return;
  try {
    const config = await env.RESEARCH_DB.prepare("SELECT expires_at,expiry_reminder_sent_for FROM canvas_api_config WHERE id='default'").first();
    const expiry = Date.parse(config?.expires_at || ''), now = Date.now();
    if (!Number.isFinite(expiry) || expiry <= now || expiry - now > 7 * 86400000 || config.expiry_reminder_sent_for === config.expires_at) return;
    const rows = (await env.RESEARCH_DB.prepare('SELECT id,payload_enc FROM weather_push_subscriptions ORDER BY updated_at DESC LIMIT 25').all()).results || [];
    let delivered = false;
    for (const row of rows) {
      try {
        const payload = await openSeal(row.payload_enc, env);
        if (!payload.subscription || !payload.reminders?.enabled) continue;
        const days = Math.max(1, Math.ceil((expiry - now) / 86400000));
        const result = await sendPush(payload.subscription, env, { title: 'Canvas token renewal reminder', body: `Your Canvas API token expires in about ${days} day${days===1?'':'s'}. Open Command Center → Settings → Integrations to replace it.`, tag: `canvas-token-expiry-${await digest(config.expires_at)}`, url: `${env.APP_ORIGIN}/?view=settings` });
        if (result === 'gone') await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(row.id).run();
        else delivered = true;
      } catch {}
    }
    if (delivered) await env.RESEARCH_DB.prepare("UPDATE canvas_api_config SET expiry_reminder_sent_for=? WHERE id='default' AND expires_at=? AND (expiry_reminder_sent_for IS NULL OR expiry_reminder_sent_for<>?)").bind(config.expires_at, config.expires_at, config.expires_at).run();
  } catch {}
}

export async function runWeatherAlertSweep(env) {
  if (!env.RESEARCH_DB || !env.WEATHER_ENCRYPTION_KEY) return;
  let rows;
  try { rows = (await env.RESEARCH_DB.prepare('SELECT id,payload_enc,created_at,updated_at FROM weather_push_subscriptions ORDER BY updated_at ASC LIMIT 25').all()).results || []; } catch { return; }
  for (const row of rows) {
    try {
      const payload = await openSeal(row.payload_enc, env), prefs = payload.preferences || {}, state = payload.state || { lastRainKey: '', lastMorningDate: '', sentSevere: [] }, location = payload.location;
      if (!payload.subscription) continue;
      const data = location ? await forecastFor(location) : null;
      const zone = data?.timezone || location?.timezone || payload.reminders?.snapshot?.timezone || 'UTC';
      const clock = localClock(zone), todayIndex = Math.max(0, (data?.daily?.time || []).indexOf(clock.date));
      let changed = false;
      if (payload.reminders?.enabled) {
        const reminderResult = await dispatchReminderRules({ payload, sendPush: (sub, message) => sendPush(sub, env, message), localClock, forecast: data, weatherText });
        if (reminderResult.gone) { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(row.id).run(); continue; }
        changed = reminderResult.changed || changed;
      }
      if (location && data && prefs.daily !== false && !payload.reminders?.preferences?.briefing && clock.time >= String(prefs.morningTime || '07:00') && clock.time < (() => { const [h,m]=String(prefs.morningTime||'07:00').split(':').map(Number); let total=h*60+m+5; return `${String(Math.floor((total%1440)/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`; })() && state.lastMorningDate !== clock.date) {
        const high = data.daily?.temperature_2m_max?.[todayIndex], low = data.daily?.temperature_2m_min?.[todayIndex], chance = data.daily?.precipitation_probability_max?.[todayIndex], code = data.daily?.weather_code?.[todayIndex];
        const body = `${weatherText(code)} today${Number.isFinite(high) ? ` · High ${Math.round(high)}°F` : ''}${Number.isFinite(low) ? ` · Low ${Math.round(low)}°F` : ''}${Number.isFinite(chance) ? ` · Rain chance up to ${Math.round(chance)}%` : ''}.`;
        const sent = await sendPush(payload.subscription, env, { title: `Today’s forecast · ${location.label || 'Your location'}`, body, tag: `weather-daily-${clock.date}`, url: '/?view=weather' });
        if (sent === 'gone') { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(row.id).run(); continue; }
        state.lastMorningDate = clock.date; changed = true;
      }
      if (location && data && prefs.rain !== false) {
        const hours = data.hourly?.time || [], probs = data.hourly?.precipitation_probability || [], threshold = Number(prefs.rainThreshold || 60), currentTime = data.current?.time || clock.date + 'T' + clock.time;
        let candidate = -1, startIndex = hours.findIndex(time => time >= currentTime);
        if (startIndex < 0) startIndex = 0;
        for (let i = startIndex; i < Math.min(hours.length, startIndex + 4); i++) if (Number(probs[i]) >= threshold) { candidate = i; break; }
        if (candidate >= 0) {
          const key = hours[candidate], recentRain = state.lastRainAt && Date.now() - Date.parse(state.lastRainAt) < 3 * 60 * 60 * 1000;
          if (state.lastRainKey !== key && !recentRain) {
            const time = key.slice(11, 16), hour = Number(time.slice(0,2)), suffix = hour < 12 ? 'AM' : 'PM', shown = `${hour % 12 || 12}${suffix}`;
            const sent = await sendPush(payload.subscription, env, { title: 'Rain likely soon', body: `${location.label || 'Your location'}: about ${Math.round(Number(probs[candidate]))}% chance around ${shown}.`, tag: `weather-rain-${key.replace(/[^0-9]/g,'')}`, urgency: 'normal', url: '/?view=weather' });
            if (sent === 'gone') { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(row.id).run(); continue; }
            state.lastRainKey = key; state.lastRainAt = new Date().toISOString(); changed = true;
          }
        }
      }
      if (location && prefs.severe !== false) {
        const alerts = await activeNwsAlerts(location, env), sentBefore = new Set(Array.isArray(state.sentSevere) ? state.sentSevere : []), nowSent = [...sentBefore];
        for (const item of alerts.slice(0, 5)) {
          if (sentBefore.has(item.id)) continue;
          const sent = await sendPush(payload.subscription, env, { title: item.p.event || 'Severe weather alert', body: String(item.p.headline || item.p.description || 'An official National Weather Service alert is active for your area.').replace(/\s+/g,' ').slice(0, 260), tag: `weather-severe-${await digest(item.id)}`, urgency: 'high', url: '/?view=weather' });
          if (sent === 'gone') { await env.RESEARCH_DB.prepare('DELETE FROM weather_push_subscriptions WHERE id=?').bind(row.id).run(); break; }
          nowSent.push(item.id); changed = true;
        }
        state.sentSevere = nowSent.slice(-50);
      }
      if (changed) {
        payload.state = state;
        if (payload.reminders?.enabled) payload.reminders.state = payload.reminders.state || {};
        if (location) payload.location.timezone = zone;
        await dispatchAndSave(row, payload, env);
      }
    } catch (error) {
      console.warn('Background push check failed for a subscription.', String(error.message || '').slice(0, 160));
    }
  }
}
