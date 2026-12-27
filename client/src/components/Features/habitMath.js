import { journalDay, shiftDay } from './journalData';

export const HABIT_PRESETS = [
  { name: 'Read', minutes: 20 }, { name: 'Walk', minutes: 20 },
  { name: 'Learn a language', minutes: 15 }, { name: 'Practice music', minutes: 20 },
  { name: 'Sketch', minutes: 15 }, { name: 'Meditate', minutes: 10 },
  { name: 'Write', minutes: 15 }, { name: 'Stretch', minutes: 10 },
];

export function habitStats(checkins, habitId, today = journalDay()) {
  const days = [...new Set(checkins.filter(c => c.habitId === habitId && c.day <= today).map(c => c.day))].sort();
  const completedDays = new Set(days);
  let cursor = completedDays.has(today) ? today : shiftDay(today, -1);
  let current = 0, best = 0, run = 0, previous;
  while (completedDays.has(cursor)) { current++; cursor = shiftDay(cursor, -1); }
  for (const day of days) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return { current, best, total: days.length, completedDays };
}

export function monthCells(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return [...Array(offset).fill(null), ...Array.from({length: count}, (_, i) => journalDay(new Date(first.getFullYear(), first.getMonth(), i + 1, 12)))];
}

// Only propose deliberate, non-overlapping blocks within today's 08:00–21:00 window.
export function habitSuggestions(habits, checkins, events, now = new Date(), today = journalDay(now)) {
  if (journalDay(now) !== today) return [];
  const active = habits.filter(h => !h.archived && h.startedOn <= today);
  const existing = [...events];
  const proposed = [];
  const endOfDay = +new Date(today+'T21:00:00');
  const midnight = +new Date(today+'T00:00:00');
  const tomorrow = +new Date(shiftDay(today, 1)+'T00:00:00');
  const step = 15 * 60000;
  for (const habit of active) {
    if (checkins.some(c => c.habitId === habit.id && c.day === today)) continue;
    if (existing.some(e => (e.habitId === habit.id || String(e.title || '').trim().toLowerCase() === habit.name.toLowerCase()) && +new Date(e.start) < tomorrow && +new Date(e.end) > midnight)) continue;
    const duration = habit.minutes * 60000;
    if (!Number.isFinite(duration) || duration <= 0) continue;
    let start = Math.ceil(Math.max(+now, +new Date(today+'T08:00:00')) / step) * step;
    for (; start + duration <= endOfDay; start += step) {
      const candidateStart = start;
      if (existing.some(e => candidateStart < +new Date(e.end) && candidateStart + duration > +new Date(e.start))) continue;
      const event = {title: habit.name, start: new Date(start).toISOString(), end: new Date(start + duration).toISOString(),
        kind: 'task', priority: 'low', categoryName: 'Hobbies', source: 'habit', habitId: habit.id, notes: 'Daily habit · check in when completed.'};
      proposed.push(event); existing.push(event); break;
    }
  }
  return proposed;
}
