const pad = n => String(n).padStart(2, '0');
const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

function addDays(date, count) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() + count);
  return d;
}
function validISO(value) {
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2])-1, Number(m[3]), 12);
  return d.getFullYear()===Number(m[1]) && d.getMonth()===Number(m[2])-1 && d.getDate()===Number(m[3]);
}
function parseNaturalTaskInput(input, baseDate = new Date()) {
  const original = String(input || '').trim();
  if (!original) return null;
  let text = original, due = '', dueTime = '', matched = false;
  const base = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12);
  const explicitISO = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (explicitISO && validISO(explicitISO[1])) { due = explicitISO[1]; text = text.replace(explicitISO[0], ' '); matched = true; }
  if (!due) {
    const monthPattern = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i;
    const m = text.match(monthPattern);
    if (m) {
      const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
      let year = Number(m[3] || base.getFullYear()), month = months.indexOf(m[1].toLowerCase()), day = Number(m[2]);
      let d = new Date(year, month, day, 12);
      if (d.getMonth() !== month || d.getDate() !== day) return null;
      if (!m[3] && d < base) { year++; d = new Date(year, month, day, 12); }
      due = isoLocal(d); text = text.replace(m[0], ' '); matched = true;
    }
  }
  if (!due) {
    const relative = text.match(/\b(in)\s+(\d{1,2})\s+(days?|weeks?)\b/i);
    if (relative) {
      const amount = Number(relative[2]) * (/week/i.test(relative[3]) ? 7 : 1);
      due = isoLocal(addDays(base, amount)); text = text.replace(relative[0], ' '); matched = true;
    }
  }
  if (!due) {
    const rel = text.match(/\b(day after tomorrow|tomorrow|today)\b/i);
    if (rel) {
      const phrase = rel[1].toLowerCase(), offset = phrase === 'tomorrow' ? 1 : phrase === 'day after tomorrow' ? 2 : 0;
      due = isoLocal(addDays(base, offset)); text = text.replace(rel[0], ' '); matched = true;
    }
  }
  if (!due) {
    const wd = text.match(/\b(?:(this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (wd) {
      const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
      const target = days.indexOf(wd[2].toLowerCase()), today = base.getDay();
      let offset = (target - today + 7) % 7;
      if (wd[1]?.toLowerCase() === 'next') offset = offset === 0 ? 7 : offset + 7;
      due = isoLocal(addDays(base, offset)); text = text.replace(wd[0], ' '); matched = true;
    }
  }
  const timePattern = /\b(?:at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const tm = text.match(timePattern) || text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (tm) {
    let hour = Number(tm[1]), minute = Number(tm[2] || 0), period = (tm[3] || '').toLowerCase();
    if (minute > 59 || hour > 23 || (!period && hour === 0)) return null;
    if (period) { if (hour < 1 || hour > 12) return null; hour = (hour % 12) + (period === 'pm' ? 12 : 0); }
    else if (hour >= 1 && hour <= 11) hour += 12; // Bare conversational times such as “at 5” default to 5 PM.
    dueTime = `${pad(hour)}:${pad(minute)}`;
    text = text.replace(tm[0], ' '); matched = true;
  }
  if (!matched) return null;
  text = text.replace(/^\s*(?:please\s+)?(?:remind\s+me\s+(?:to\s+)?)?/i, ' ')
    .replace(/^\s*(?:on|for|by)\s+/i, ' ')
    .replace(/\b(?:on|for|by)\s*$/i, ' ')
    .replace(/[\s,.;–—-]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  return { title: text || 'Reminder', due, dueTime, matched: true };
}

export { parseNaturalTaskInput };
