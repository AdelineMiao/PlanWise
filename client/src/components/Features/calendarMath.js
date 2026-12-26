// Calendar layout uses local wall-clock time. At 60 px/hour, one minute = one px.
export const HOUR_HEIGHT = 60;
export const DAY_MINUTES = 24 * 60;
export const dayKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const dayStart = d => new Date(d.getFullYear(),d.getMonth(),d.getDate());
export const addDays = (d,n) => new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
export const startWeek = d => addDays(d,-((d.getDay()+6)%7));
export const sameDay = (a,b) => dayKey(a)===dayKey(b);
export const monthStart = d => new Date(d.getFullYear(),d.getMonth(),1);
export const offsetMonth = (d,n) => new Date(d.getFullYear(),d.getMonth()+n,1);
export const monthDays = d => Array.from({length:42},(_,i)=>addDays(startWeek(monthStart(d)),i));
export const validEvent = e => e.start instanceof Date && e.end instanceof Date &&
  Number.isFinite(e.start.getTime()) && Number.isFinite(e.end.getTime()) && e.end>e.start;
export const eventKind = e => e.conflict?'conflict':e.kind==='task'?'task':'event';
export const clockMinute = d => d.getHours()*60+d.getMinutes()+d.getSeconds()/60;
export const formatTime = d => d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
export const localInput = d => dayKey(d)+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
export function navigateDate(d,view,delta) {
  if(view==='month')return offsetMonth(d,delta);
  return addDays(d,view==='week'?7*delta:delta);
}
export function viewBounds(date,view) {
  const start=view==='month'?monthStart(date):view==='week'?startWeek(date):dayStart(date);
  const end=view==='month'?offsetMonth(start,1):addDays(start,view==='week'?7:1);
  return {start,end};
}
export function intersects(e,start,end) { return validEvent(e)&&e.start<end&&e.end>start; }
export function periodStats(events,date,view) {
  const {start,end}=viewBounds(date,view);
  const selected=events.filter(e=>intersects(e,start,end));
  const minutes=selected.reduce((n,e)=>n+(Math.min(e.end.getTime(),end.getTime())-Math.max(e.start.getTime(),start.getTime()))/60000,0);
  return {count:selected.length,minutes,taskCount:selected.filter(e=>e.kind==='task').length,conflictCount:selected.filter(e=>e.conflict).length};
}
export function formatDuration(min) {
  const total=Math.max(0,Math.round(min));
  return (Math.floor(total/60)?Math.floor(total/60)+'h':'')+(total%60?(total>=60?' ':'')+(total%60)+'m':'')||'0h';
}
// Clip overnight/multi-day events to this day's bounds. Offset is based on the
// displayed local clock; DST repeated hours remain visible rather than vanishing.
export function segmentsForDay(events,date) {
  const start=dayStart(date),end=addDays(start,1);
  return events.filter(e=>intersects(e,start,end)).map(event=>{
    const startsBefore=event.start<start,endsAfter=event.end>end;
    const a=startsBefore?0:clockMinute(event.start);
    let b=event.end>=end?DAY_MINUTES:clockMinute(event.end);
    if(b<=a)b=Math.min(DAY_MINUTES,a+Math.max(1,(event.end-event.start)/60000));
    return {event,startMinute:a,endMinute:b,startsBefore,endsAfter};
  }).sort((a,b)=>a.startMinute-b.startMinute||b.endMinute-a.endMinute||String(a.event.id).localeCompare(String(b.event.id)));
}
// Partition connected overlap groups. Within a group, place each segment in the
// first available column; the maximum simultaneous occupancy determines width.
export function layoutDay(events,date) {
  const segments=segmentsForDay(events,date);
  const result=[];
  let group=[],groupEnd=-1;
  const finish=()=>{
    if(!group.length)return;
    const occupied=[];
    const placed=group.map(s=>{
      let col=occupied.findIndex(end=>end<=s.startMinute);
      if(col<0)col=occupied.length;
      occupied[col]=s.endMinute;
      return {...s,col};
    });
    placed.forEach(s=>result.push({...s,columns:occupied.length,top:s.startMinute*HOUR_HEIGHT/60,height:(s.endMinute-s.startMinute)*HOUR_HEIGHT/60}));
    group=[];
  };
  for(const s of segments) {
    if(group.length&&s.startMinute>=groupEnd){finish();groupEnd=-1;}
    group.push(s);groupEnd=Math.max(groupEnd,s.endMinute);
  }
  finish();
  return result;
}
export function rangeLabel(date,view) {
  if(view==='month')return date.toLocaleDateString([], {month:'long',year:'numeric'});
  if(view==='day')return date.toLocaleDateString([], {weekday:'long',month:'short',day:'numeric',year:'numeric'});
  const a=startWeek(date),b=addDays(a,6);
  if(a.getFullYear()!==b.getFullYear())return a.toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'})+' – '+b.toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'});
  if(a.getMonth()!==b.getMonth())return a.toLocaleDateString([], {month:'short',day:'numeric'})+' – '+b.toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'});
  return a.toLocaleDateString([], {month:'long'})+' '+a.getDate()+'–'+b.getDate()+', '+a.getFullYear();
}

// Pointer edits use a 15-minute wall-clock grid. Moving an existing event
// preserves actual elapsed duration, including events crossing midnight/DST.
export const SNAP_MINUTES=15;
export function calendarDayDifference(a,b) {
  return Math.round((Date.UTC(a.getFullYear(),a.getMonth(),a.getDate())-Date.UTC(b.getFullYear(),b.getMonth(),b.getDate()))/86400000);
}
export function snappedTimeRange(event,mode,anchorDay,anchorMinute,targetDay,targetMinute) {
  const raw=calendarDayDifference(targetDay,anchorDay)*DAY_MINUTES+targetMinute-anchorMinute;
  const delta=Math.round(raw/SNAP_MINUTES)*SNAP_MINUTES;
  if(!delta)return {start:new Date(event.start),end:new Date(event.end)};
  const shift=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes()+delta,d.getSeconds(),d.getMilliseconds());
  const minimum=SNAP_MINUTES*60000;
  if(mode==='resize-start')return {start:new Date(Math.min(shift(event.start).getTime(),event.end.getTime()-minimum)),end:new Date(event.end)};
  if(mode==='resize-end')return {start:new Date(event.start),end:new Date(Math.max(shift(event.end).getTime(),event.start.getTime()+minimum))};
  const start=shift(event.start);
  return {start,end:new Date(start.getTime()+event.end.getTime()-event.start.getTime())};
}
// All categories (including hidden ones) are checked. End==start is not
// an overlap. Invalid rows are ignored, and the event itself is excluded.
export function conflictingEvents(candidate,events) {
  if(!validEvent(candidate))return [];
  return events.filter(e=>e.id!==candidate.id&&intersects(e,candidate.start,candidate.end)).sort((a,b)=>a.start-b.start);
}
export function withConflictFlags(events) {
  const ids=new Set();
  const sorted=events.filter(validEvent).slice().sort((a,b)=>a.start-b.start||b.end-a.end);
  let longest=null;
  for(const event of sorted) {
    if(longest&&event.start<longest.end){ids.add(longest.id);ids.add(event.id);}
    if(!longest||event.end>longest.end)longest=event;
  }
  // Derive both sides from real intervals rather than retaining a stale AI flag.
  return events.map(event=>({...event,conflict:ids.has(event.id)}));
}
