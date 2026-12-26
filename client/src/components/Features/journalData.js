export function journalDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function shiftDay(day, offset) {
  const d = new Date(day+'T12:00:00');
  d.setDate(d.getDate()+offset);
  return journalDay(d);
}
export function journalRange(end, count) {
  return Array.from({ length:count }, (_,i)=>shiftDay(end,i-count+1));
}
export function calendarSummary(events, day) {
  const start = new Date(day+'T00:00:00'), end = new Date(shiftDay(day,1)+'T00:00:00');
  const items = events.filter(e=>new Date(e.start)<end && new Date(e.end)>start).sort((a,b)=>new Date(a.start)-new Date(b.start));
  const intervals=items.map(e=>[Math.max(+start,+new Date(e.start)),Math.min(+end,+new Date(e.end))]);
  let minutes=0, last=0;
  for (const [a,b] of intervals) { minutes+=Math.max(0,b-Math.max(a,last))/60000; last=Math.max(last,b); }
  return { items, minutes:Math.round(minutes) };
}
export function duration(seconds) {
  if(seconds===null || seconds===undefined) return '—';
  const m=Math.round(seconds/60);
  return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';
}
