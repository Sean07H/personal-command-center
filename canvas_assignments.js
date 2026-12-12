const enc = new TextEncoder();
const dec = new TextDecoder();
const API = 'https://fisd.instructure.com/api/v1';
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const un64 = value => Uint8Array.from(atob(String(value).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(value).length % 4) % 4)), c => c.charCodeAt(0));

function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } });
}
async function encryptionKey(env) {
  if (!env.CANVAS_API_ENCRYPTION_KEY || env.CANVAS_API_ENCRYPTION_KEY.length < 32) throw new Error('Add CANVAS_API_ENCRYPTION_KEY as a Worker secret with at least 32 characters.');
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(env.CANVAS_API_ENCRYPTION_KEY));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function encryptToken(token, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(env), enc.encode(token));
  return `${b64(iv)}.${b64(cipher)}`;
}
async function decryptToken(value, env) {
  const [iv, cipher] = String(value || '').split('.');
  if (!iv || !cipher) throw new Error('Saved Canvas connection is unreadable. Reconnect it.');
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, await encryptionKey(env), un64(cipher)));
}
async function readJson(request, max = 8000) {
  const text = await request.text();
  if (text.length > max) throw new Error('Request is too large.');
  try { return text ? JSON.parse(text) : {}; } catch { throw new Error('Invalid JSON request.'); }
}
async function getConfig(env) {
  return env.RESEARCH_DB.prepare("SELECT token_enc,expires_at,connected_at,last_sync_at,last_error,expiry_reminder_sent_for FROM canvas_api_config WHERE id='default'").first();
}
function publicStatus(row) {
  if (!row) return { configured: false, expiresAt: '', connectedAt: '', lastSyncAt: '', lastError: '', daysRemaining: null };
  const remaining = Math.ceil((Date.parse(row.expires_at) - Date.now()) / 86400000);
  return { configured: true, expiresAt: row.expires_at, connectedAt: row.connected_at || '', lastSyncAt: row.last_sync_at || '', lastError: row.last_error || '', daysRemaining: Number.isFinite(remaining) ? remaining : null };
}
async function requestCanvas(path, token) {
  const url = new URL(/^https:\/\//i.test(path) ? path : String(path).replace(/^\/+/, ''), `${API}/`);
  if (url.origin !== new URL(API).origin || !url.pathname.startsWith('/api/v1/')) throw new Error('Invalid Canvas API path.');
  let response;
  try {
    response = await fetch(url.href, { method: 'GET', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(12000) });
  } catch (e) {
    console.log('canvas fetch failed', e?.name, e?.message);
    const why = e?.name === 'TimeoutError' ? 'timed out after 12 seconds' : String(e?.message || e?.name || 'network error').slice(0, 120);
    throw new Error(`Could not reach Canvas (${why}).`);
  }
  if (response.status >= 300 && response.status < 400) throw new Error(`Canvas redirected the request (HTTP ${response.status}) to ${String(response.headers.get('Location') || 'another address').slice(0, 120)}.`);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error(`Canvas rejected the API token (HTTP ${response.status}). Check that it is active and belongs to your FISD Canvas account.`);
    throw new Error(`Canvas API request failed (HTTP ${response.status}).`);
  }
  let data;
  try { data = await response.json(); } catch { throw new Error('Canvas returned an unreadable API response.'); }
  return { data, link: response.headers.get('Link') || '' };
}
async function listPaginated(path, token, maxPages) {
  let out = [], next = path;
  for (let page = 0; next && page < maxPages; page++) {
    const { data, link } = await requestCanvas(next, token);
    if (!Array.isArray(data)) throw new Error('Canvas returned an unexpected list response.');
    out.push(...data);
    const match = link.match(/<([^>]+)>;\s*rel="next"/);
    if (!match) { next = ''; continue; }
    const parsed = new URL(match[1]);
    if (parsed.origin !== new URL(API).origin || !parsed.pathname.startsWith('/api/v1/')) throw new Error('Canvas returned an unsafe pagination link.');
    next = parsed.href;
  }
  return out;
}
async function loadAssignments(token, env) {
  const courses = await listPaginated('/courses?enrollment_state=active&per_page=100', token, 2);
  const active = courses.filter(c => Number.isInteger(Number(c.id)) && c.name && c.workflow_state !== 'deleted').slice(0, 35);
  const assignments = [];
  for (let i = 0; i < active.length; i += 5) {
    const rows = await Promise.all(active.slice(i, i + 5).map(async course => {
      const list = await listPaginated(`/courses/${encodeURIComponent(course.id)}/assignments?per_page=100&order_by=due_at`, token, 1);
      return list.map(a => ({
        id: String(a.id), courseId: String(course.id), courseName: String(course.name || course.course_code || 'Canvas course').slice(0, 180),
        title: String(a.name || 'Untitled assignment').slice(0, 240), description: String(a.description || '').slice(0, 12000),
        dueAt: a.due_at || null, pointsPossible: a.points_possible == null ? null : Number(a.points_possible),
        htmlUrl: typeof a.html_url === 'string' && a.html_url.startsWith('https://fisd.instructure.com/') ? a.html_url : '',
        published: a.published !== false
      })).filter(a => a.published);
    }));
    for (const list of rows) assignments.push(...list);
  }
  assignments.sort((a, b) => Date.parse(a.dueAt || '9999-12-31') - Date.parse(b.dueAt || '9999-12-31') || a.courseName.localeCompare(b.courseName) || a.title.localeCompare(b.title));
  const refreshedAt = new Date().toISOString();
  await env.RESEARCH_DB.prepare("UPDATE canvas_api_config SET last_sync_at=?,last_error=NULL WHERE id='default'").bind(refreshedAt).run();
  return { assignments: assignments.slice(0, 250), courseCount: active.length, assignmentCount: assignments.length, limited: active.length < courses.length || assignments.length > 250, refreshedAt };
}
async function searchAssignmentWeb(query, env) {
  if (!env.TAVILY_API_KEY) throw new Error('Web research is not configured. Add TAVILY_API_KEY as a Worker secret.');
  const q = String(query || '').trim();
  if (q.length < 8 || q.length > 800) throw new Error('The assignment research query must be 8–800 characters.');
  let response;
  try {
    response = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { Authorization: `Bearer ${env.TAVILY_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, topic: 'general', search_depth: 'basic', max_results: 5, include_answer: false, include_raw_content: false }), signal: AbortSignal.timeout(18000) });
  } catch { throw new Error('Web research could not reach Tavily. Try again or generate a draft without web research.'); }
  if (!response.ok) throw new Error(`Tavily search failed (HTTP ${response.status}). Try again or generate a draft without web research.`);
  let data;
  try { data = await response.json(); } catch { throw new Error('Tavily returned an unreadable search response.'); }
  return { results: (Array.isArray(data.results) ? data.results : []).slice(0, 5).map(x => ({ title: String(x.title || 'Source').slice(0, 240), url: typeof x.url === 'string' && x.url.startsWith('https://') ? x.url.slice(0, 1500) : '', content: String(x.content || '').slice(0, 900) })).filter(x => x.url && x.content) };
}
async function connect(body, env) {
  const token = String(body.accessToken || '').replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, ''), expires = Date.parse(body.expiresAt || ''), nowMs = Date.now();
  if (token.length < 20 || token.length > 2000) throw new Error(`The pasted token is only ${token.length} characters, which looks incomplete. Copy the whole token from Canvas and paste it again.`);
  if (!/^[\x21-\x7E]+$/.test(token)) throw new Error('The token contains hidden or non-standard characters. Copy it again from Canvas.');
  if (!Number.isFinite(expires) || expires <= nowMs || expires > nowMs + 30 * 86400000 + 5 * 60000) throw new Error('Choose a Canvas token expiration within the next 30 days.');
  await encryptionKey(env);
  await requestCanvas('/users/self/profile', token); // Verify before persisting the secret.
  const now = new Date().toISOString(), exp = new Date(expires).toISOString(), encrypted = await encryptToken(token, env);
  await env.RESEARCH_DB.prepare("INSERT INTO canvas_api_config(id,token_enc,expires_at,connected_at,last_sync_at,last_error,expiry_reminder_sent_for) VALUES('default',?,?,?,'',NULL,NULL) ON CONFLICT(id) DO UPDATE SET token_enc=excluded.token_enc,expires_at=excluded.expires_at,connected_at=excluded.connected_at,last_sync_at='',last_error=NULL,expiry_reminder_sent_for=NULL").bind(encrypted, exp, now).run();
  try {
    const data = await loadAssignments(token, env);
    return { ok: true, ...publicStatus(await getConfig(env)), ...data };
  } catch (error) {
    await env.RESEARCH_DB.prepare("UPDATE canvas_api_config SET last_error=? WHERE id='default'").bind(String(error.message || 'Canvas sync failed.').slice(0, 300)).run();
    return { ok: true, ...publicStatus(await getConfig(env)), assignments: [], courseCount: 0, assignmentCount: 0, limited: false, refreshedAt: '', syncError: String(error.message || 'Canvas sync failed.').slice(0, 300) };
  }
}
export async function handleCanvasAssignments(request, env, origin) {
  if (!env.RESEARCH_DB) return json({ error: 'Bind RESEARCH_DB and apply canvas_api.sql first.' }, 503, origin);
  try { await env.RESEARCH_DB.prepare("SELECT id FROM canvas_api_config WHERE id='default'").first(); }
  catch { return json({ error: 'Apply canvas_api.sql to RESEARCH_DB before using Canvas assignment sync.' }, 503, origin); }
  try {
    if (request.method === 'GET') return json({ ok: true, ...publicStatus(await getConfig(env)) }, 200, origin);
    if (request.method === 'DELETE') {
      await env.RESEARCH_DB.prepare("DELETE FROM canvas_api_config WHERE id='default'").run();
      return json({ ok: true, configured: false, assignments: [] }, 200, origin);
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, origin);
    const body = await readJson(request, 10000);
    if (body.action === 'research') return json(await searchAssignmentWeb(body.query, env), 200, origin);
    if (body.action === 'connect') return json(await connect(body, env), 200, origin);
    if (body.action !== 'refresh') return json({ error: 'Unknown Canvas action.' }, 400, origin);
    const row = await getConfig(env);
    if (!row?.token_enc) return json({ error: 'Connect a Canvas API token first.' }, 404, origin);
    if (Date.parse(row.expires_at) <= Date.now()) return json({ error: 'The Canvas API token expired. Generate a new token and reconnect.' }, 401, origin);
    const token = await decryptToken(row.token_enc, env);
    try {
      const data = await loadAssignments(token, env);
      return json({ ok: true, ...publicStatus(await getConfig(env)), ...data }, 200, origin);
    } catch (error) {
      await env.RESEARCH_DB.prepare("UPDATE canvas_api_config SET last_error=? WHERE id='default'").bind(String(error.message || 'Canvas sync failed.').slice(0, 300)).run();
      throw error;
    }
  } catch (error) {
    const message = String(error.message || 'Canvas assignment request failed.').slice(0, 300);
    const status = /CANVAS_API_ENCRYPTION_KEY|Apply canvas_api.sql|Bind RESEARCH_DB/.test(message) ? 503 : /expired|rejected.*token/i.test(message) ? 401 : 400;
    return json({ error: message }, status, origin);
  }
}
