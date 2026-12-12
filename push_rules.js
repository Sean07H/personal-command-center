// Schedule math used by the encrypted background-push sweep.
export function zonedWallTimeEpoch(date, time, timezone) {
  const [year, month, day] = String(date).split('-').map(Number);
  const [hour, minute] = String(time || '00:00').split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess));
    const get = t => Number(parts.find(p => p.type === t)?.value || 0);
    const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    guess += target - shown;
  }
  return guess;
}
export function isDueInWindow(target, now = Date.now(), beforeMs = 10 * 60_000, afterMs = 5 * 60_000) {
  return target > now - beforeMs && target <= now + afterMs;
}
