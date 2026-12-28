const WEEK_DAYS = [
  { value: 1, short: 'Mon', name: 'Monday' },
  { value: 2, short: 'Tue', name: 'Tuesday' },
  { value: 3, short: 'Wed', name: 'Wednesday' },
  { value: 4, short: 'Thu', name: 'Thursday' },
  { value: 5, short: 'Fri', name: 'Friday' },
  { value: 6, short: 'Sat', name: 'Saturday' },
  { value: 0, short: 'Sun', name: 'Sunday' },
];

const minutesOf = value => {
  const [hours, minutes] = String(value || '').split(':').map(Number);
  return hours * 60 + minutes;
};

function prettyTime(value) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''))) return String(value || '');
  const [hours, minutes] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

function dayDate(day, now = new Date()) {
  const offset = (day - now.getDay() + 7) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
}

function nextClassOccurrence(classes, now = new Date()) {
  const next = [];
  for (const course of classes) {
    for (const day of course.days) {
      for (let offset = 0; offset < 8; offset++) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
        if (date.getDay() !== Number(day)) continue;
        const start = new Date(date);
        const end = new Date(date);
        const [startHour, startMinute] = course.start.split(':').map(Number);
        const [endHour, endMinute] = course.end.split(':').map(Number);
        start.setHours(startHour, startMinute, 0, 0);
        end.setHours(endHour, endMinute, 0, 0);
        if (end <= now) continue;
        next.push({ course, start, end });
        break;
      }
    }
  }
  next.sort((a, b) => a.start - b.start);
  return next[0] || null;
}

function timeUntil(start, now = new Date()) {
  const total = Math.max(0, Math.ceil((start - now) / 60000));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
}

function conflictsFor(course, day, classes) {
  const start = minutesOf(course.start);
  const end = minutesOf(course.end);
  return classes.filter(other => other.id !== course.id
    && other.days.includes(day)
    && start < minutesOf(other.end)
    && minutesOf(other.start) < end);
}

function campusRouteHref(fromBuilding, toBuilding, fromCourse, toCourse, availableMinutes) {
  const query = new URLSearchParams();
  if (fromBuilding) query.set('routeFrom', fromBuilding);
  if (toBuilding) query.set('routeTo', toBuilding);
  if (fromCourse) query.set('routeFromLabel', fromCourse);
  if (toCourse) query.set('routeToLabel', toCourse);
  if (Number.isFinite(availableMinutes) && availableMinutes >= 0) query.set('availableMinutes', String(availableMinutes));
  const serialized = query.toString();
  return `./campus-explorer.html${serialized ? `?${serialized}` : ''}`;
}

const COURSE_COLORS = {
  orange: '#ff6a00', blue: '#5e9bff', purple: '#b07bff',
  green: '#39c98a', cyan: '#33c5cc', pink: '#ed6baa', gold: '#e5b448',
};

function classCard(course, day, classes, esc, nextCourse, termName) {
  const conflicts = conflictsFor(course, day, classes);
  const color = COURSE_COLORS[course.color] || COURSE_COLORS.orange;
  const isDifferentBuilding = nextCourse && !conflicts.length && nextCourse.building.trim().toLowerCase() !== course.building.trim().toLowerCase();
  const availableMinutes = nextCourse ? minutesOf(nextCourse.start) - minutesOf(course.end) : null;
  const routeHref = isDifferentBuilding
    ? campusRouteHref(course.building, nextCourse.building, course.course, nextCourse.course, availableMinutes)
    : './campus-explorer.html';
  const routeLabel = isDifferentBuilding ? `Route to ${nextCourse.course}` : `Open campus explorer for ${course.course}`;
  const routeText = isDifferentBuilding ? `→ ${esc(nextCourse.course)}` : '↗ Map';
  return `<article class="class-card ${conflicts.length ? 'class-card-conflict' : ''}" style="--course-color:${color}">
    <div class="class-card-time"><b>${esc(prettyTime(course.start))}</b><span>${esc(prettyTime(course.end))}</span></div>
    <div class="class-card-main"><div class="class-course-title"><span class="class-color-dot" aria-hidden="true"></span><b>${esc(course.course)}</b>${termName ? `<small class="class-term-tag">${esc(termName)}</small>` : ''}</div><div class="class-card-location">${esc(course.building)}${course.room ? ` · Room ${esc(course.room)}` : ''}</div>
      ${conflicts.length ? `<small class="class-conflict-note">Overlaps ${conflicts.map(item => esc(item.course)).join(', ')}</small>` : ''}
    </div>
    <div class="class-card-actions"><a class="class-route-link" href="${esc(routeHref)}" aria-label="${esc(routeLabel)}" title="${esc(routeLabel)}">${routeText}</a><button class="mini-icon" data-edit-class="${esc(course.id)}" aria-label="Edit ${esc(course.course)}">✎</button><button class="mini-icon" data-delete-class="${esc(course.id)}" aria-label="Delete ${esc(course.course)}">×</button></div>
  </article>`;
}

export function createClassesView({ state, esc, selectedDay, selectedTerm = 'all' }) {
  function classesView() {
    const courses = Array.isArray(state.classes) ? state.classes : [];
    const terms = Array.isArray(state.terms) ? state.terms : [];
    const validTerm = selectedTerm === 'all' || selectedTerm === 'unassigned' || terms.some(term => term.id === selectedTerm);
    const termFilter = validTerm ? selectedTerm : 'all';
    const visibleCourses = termFilter === 'all' ? courses : termFilter === 'unassigned' ? courses.filter(course => !course.termId) : courses.filter(course => course.termId === termFilter);
    const termById = new Map(terms.map(term => [term.id, term.name]));
    const termGroups = new Set(courses.map(course => course.termId || 'unassigned'));
    const today = new Date();
    const day = Number.isInteger(Number(selectedDay)) ? Number(selectedDay) : today.getDay();
    const selected = WEEK_DAYS.find(item => item.value === day) || WEEK_DAYS[0];
    const date = dayDate(day, today);
    const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
    const list = visibleCourses.filter(item => item.days.includes(day)).sort((a, b) => a.start.localeCompare(b.start));
    const upcoming = nextClassOccurrence(visibleCourses, today);
    const nextMarkup = upcoming
      ? `<div class="class-next-up"><div class="class-next-icon">${upcoming.start <= today ? '●' : '↗'}</div><div><small>${upcoming.start <= today ? 'HAPPENING NOW' : 'UP NEXT'}</small><b>${esc(upcoming.course.course)}</b><span>${esc(upcoming.course.building)}${upcoming.course.room ? ` · Room ${esc(upcoming.course.room)}` : ''}</span></div><div class="class-next-time"><b>${esc(prettyTime(upcoming.course.start))}</b><span>${upcoming.start <= today ? `Ends ${esc(prettyTime(upcoming.course.end))}` : `In ${esc(timeUntil(upcoming.start, today))}`}</span></div><a class="secondary-button small-button class-route-cta" href="${esc(campusRouteHref('', upcoming.course.building, '', upcoming.course.course))}">Route to this class ↗</a></div>`
      : `<div class="empty">${visibleCourses.length ? `No upcoming classes in ${termFilter === 'all' ? 'this view' : 'this term'}.` : 'No classes in this selection yet.'}</div>`;
    const selectedTermRecord = terms.find(term => term.id === termFilter);
    const termToolbar = `<div class="class-term-toolbar"><label for="classTermFilter">Term</label><select class="select" id="classTermFilter" data-term-filter><option value="all" ${termFilter === 'all' ? 'selected' : ''}>All terms</option><option value="unassigned" ${termFilter === 'unassigned' ? 'selected' : ''}>Unassigned</option>${terms.map(term => `<option value="${esc(term.id)}" ${termFilter === term.id ? 'selected' : ''}>${esc(term.name)}</option>`).join('')}</select><button class="secondary-button small-button" data-action="new-term">＋ Add term</button>${selectedTermRecord ? `<button class="mini-icon" data-action="rename-class-term" aria-label="Rename ${esc(selectedTermRecord.name)}" title="Rename term">✎</button><button class="mini-icon" data-action="delete-class-term" aria-label="Delete ${esc(selectedTermRecord.name)}" title="Delete term">×</button>` : ''}</div>`;
    const upcomingMarkup = termFilter === 'all' && termGroups.size > 1
      ? `<div class="notice class-term-hint">Select a term to see its next upcoming class; classes from different terms may not run at the same time.</div>`
      : visibleCourses.length ? nextMarkup : '';

    return `<div class="section-heading" style="margin-top:0"><div><h2>Class schedule</h2><p class="subtle">Your recurring weekly classes, saved in this browser.</p></div><button class="primary-button" data-action="new-class">＋ Add class</button></div>
      ${termToolbar}
      ${upcomingMarkup}
      <section class="panel class-schedule-panel">
        <div class="class-day-tabs" role="tablist" aria-label="Choose a day">
          ${WEEK_DAYS.map(item => `<button class="pill ${item.value === day ? 'active' : ''} ${item.value === today.getDay() ? 'class-day-today' : ''}" role="tab" aria-selected="${item.value === day}" data-class-day="${item.value}"><span>${item.short}</span><small>${visibleCourses.filter(course => course.days.includes(item.value)).length}</small></button>`).join('')}
        </div>
        <div class="panel-title class-day-heading"><h2>${selected.name}</h2><small>${dateLabel} · ${list.length} class${list.length === 1 ? '' : 'es'}</small></div>
        ${list.length ? `<div class="class-list">${list.map((course, index) => { const cohort = visibleCourses.filter(item => (item.termId || '') === (course.termId || '')); const next = list.slice(index + 1).find(item => (item.termId || '') === (course.termId || '')); return classCard(course, day, cohort, esc, next, termFilter === 'all' ? termById.get(course.termId) : ''); }).join('')}</div>` : `<div class="empty">No classes on ${selected.name} in this term. Choose another day or add a class.</div>`}
      </section>
      <details class="notice notice-disclosure class-schedule-note"><summary><strong>ⓘ Schedule and location notes</strong></summary><p>Each entry repeats on the selected weekdays. A class card’s route link passes the selected class and its next class to the campus explorer; the upcoming-class link passes the destination. If a building name cannot be matched, select the missing point manually; if no path connects the buildings, choose nearby points with the Navigation panel’s A/B controls. “Map” opens the explorer without a prefilled route. Building and room are schedule details only; indoor directions and room-level floor plans are not available. Check your official class schedule for room changes.</p></details>`;
  }
  return { classesView };
}
