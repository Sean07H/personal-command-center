// Worker-side reminder scheduling helpers; all schedule metadata is passed in an already-decrypted payload.
import { isDueInWindow, zonedWallTimeEpoch } from './push_rules.js';

const priorityRank = { urgent: 0, high: 1, normal: 2, low: 3 };
function shortTime(value) {
  const [h, m] = String(value || '00:00').split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'AM' : 'PM'}`;
}
function reminderKey(value) { return `${value.id}|${value.date || value.due}|${value.time || value.dueTime || '09:00'}`; }
function compact(value, max) { return String(value || '').replace(/\s+/g, ' ').slice(0, max); }

export async function dispatchReminderRules({ payload, sendPush, now = Date.now(), localClock, forecast, weatherText }) {
  const reminders = payload.reminders;
  if (!reminders?.enabled || !payload.subscription) return { changed: false, gone: false };
  const snapshot = reminders.snapshot || {}, prefs = reminders.preferences || {}, zone = snapshot.timezone || payload.location?.timezone || 'UTC';
  const clock = localClock(zone, new Date(now)), state = reminders.state || { sentTasks: [], sentEvents: [], lastBriefingDate: '' };
  const sentTasks = new Set(Array.isArray(state.sentTasks) ? state.sentTasks : []), sentEvents = new Set(Array.isArray(state.sentEvents) ? state.sentEvents : []);
  let changed = false;
  if (prefs.taskDue !== false) {
    for (const task of (snapshot.tasks || [])) {
      if (task.done || !task.due) continue;
      const time = task.dueTime || '09:00', key = reminderKey({ ...task, dueTime: time });
      if (sentTasks.has(key)) continue;
      const target = zonedWallTimeEpoch(task.due, time, zone);
      if (!isDueInWindow(target, now)) continue;
      const sent = await sendPush(payload.subscription, { title: 'Task due', body: `${compact(task.title, 170)} · ${shortTime(time)}${task.priority === 'urgent' ? ' · Urgent' : ''}`, tag: `task-due-${key}`, url: `${payload.appUrl || ''}/?view=tasks` });
      if (sent === 'gone') return { changed, gone: true };
      sentTasks.add(key); changed = true;
    }
  }
  if (prefs.eventSoon !== false) {
    for (const event of (snapshot.events || [])) {
      if (event.recurring || !event.date || !event.time) continue;
      const key = reminderKey(event);
      if (sentEvents.has(key)) continue;
      const start = zonedWallTimeEpoch(event.date, event.time, zone), notifyAt = start - 30 * 60_000;
      if (!isDueInWindow(notifyAt, now)) continue;
      const sent = await sendPush(payload.subscription, { title: 'Event in 30 minutes', body: `${compact(event.title, 170)} · ${shortTime(event.time)}`, tag: `event-soon-${key}`, urgency: 'high', url: `${payload.appUrl || ''}/?view=calendar` });
      if (sent === 'gone') return { changed, gone: true };
      sentEvents.add(key); changed = true;
    }
  }
  const briefingTime = prefs.briefingTime || '07:00';
  const briefingDue = prefs.briefing === true && state.lastBriefingDate !== clock.date && isDueInWindow(zonedWallTimeEpoch(clock.date, briefingTime, zone), now, 5 * 60_000, 5 * 60_000);
  if (briefingDue) {
    const todaysEvents = (snapshot.events || []).filter(e => !e.recurring && e.date === clock.date && e.time).sort((a, b) => a.time.localeCompare(b.time)).slice(0, 4);
    const openTasks = (snapshot.tasks || []).filter(t => !t.done && t.due && t.due <= clock.date).sort((a, b) => (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2) || String(a.due).localeCompare(String(b.due))).slice(0, 4);
    const topTasks = openTasks.length ? openTasks : (snapshot.tasks || []).filter(t => !t.done).sort((a, b) => (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2) || String(a.due || '9999').localeCompare(String(b.due || '9999'))).slice(0, 3);
    const lines = [];
    lines.push(topTasks.length ? `Tasks: ${topTasks.map(t => compact(t.title, 55)).join('; ')}` : 'Tasks: no open tasks in the reminder snapshot.');
    lines.push(todaysEvents.length ? `Events: ${todaysEvents.map(e => `${shortTime(e.time)} ${compact(e.title, 45)}`).join('; ')}` : 'Events: none on today’s schedule.');
    if (forecast) {
      const dayIndex = Math.max(0, (forecast.daily?.time || []).indexOf(clock.date));
      const high = forecast.daily?.temperature_2m_max?.[dayIndex], chance = forecast.daily?.precipitation_probability_max?.[dayIndex], code = forecast.daily?.weather_code?.[dayIndex];
      lines.push(`Weather: ${weatherText(code)}${Number.isFinite(high) ? ` · High ${Math.round(high)}°F` : ''}${Number.isFinite(chance) ? ` · Rain chance ${Math.round(chance)}%` : ''}.`);
      const times = forecast.hourly?.time || [], probs = forecast.hourly?.precipitation_probability || [], from = forecast.current?.time || `${clock.date}T${clock.time}`;
      let rainIndex = -1;
      for (let i = 0; i < times.length; i++) if (times[i] >= from && times[i] <= `${clock.date}T23:59` && Number(probs[i]) >= Number(payload.preferences?.rainThreshold || 60)) { rainIndex = i; break; }
      if (rainIndex >= 0) lines.push(`Rain warning: about ${Math.round(Number(probs[rainIndex]))}% near ${shortTime(times[rainIndex].slice(11, 16))}.`);
    }
    const sent = await sendPush(payload.subscription, { title: `Morning briefing · ${clock.date}`, body: lines.join(' '), tag: `morning-briefing-${clock.date}`, url: `${payload.appUrl || ''}/?view=home` });
    if (sent === 'gone') return { changed, gone: true };
    state.lastBriefingDate = clock.date; changed = true;
  }
  state.sentTasks = [...sentTasks].slice(-200);
  state.sentEvents = [...sentEvents].slice(-200);
  reminders.state = state;
  return { changed, gone: false };
}
