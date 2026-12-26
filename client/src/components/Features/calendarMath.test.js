import {dayKey, startWeek, addDays, monthDays, navigateDate, viewBounds, periodStats, formatDuration, segmentsForDay, layoutDay, snappedTimeRange, conflictingEvents, withConflictFlags} from './calendarMath';
const dt=(day,h=0,m=0)=>new Date(2026,11,day,h,m);
const event=(id,start,end,kind='event')=>({id,title:id,start,end,kind});
test('Monday-first week and date navigation handle month and year boundaries',()=>{
 expect(dayKey(startWeek(dt(27)))).toBe('2026-12-21');
 expect(dayKey(navigateDate(dt(28),'week',1))).toBe('2027-01-04');
 expect(dayKey(navigateDate(dt(31),'month',1))).toBe('2027-01-01');
 expect(monthDays(dt(1))).toHaveLength(42);
 expect(dayKey(viewBounds(dt(20),'month').end)).toBe('2027-01-01');
});
test('10:30 to 12:30 maps to 630px from midnight and 120px height',()=>{
 const placed=layoutDay([event('meeting',dt(21,10,30),dt(21,12,30))],dt(21))[0];
 expect(placed.top).toBe(630);expect(placed.height).toBe(120);expect(placed.columns).toBe(1);
});
test('Overlapping events share columns; touching or unrelated events regain available width',()=>{
 const events=[event('A',dt(21,9),dt(21,11)),event('B',dt(21,9,30),dt(21,10)),event('C',dt(21,10),dt(21,10,30)),event('D',dt(21,11),dt(21,12))];
 const p=layoutDay(events,dt(21));
 expect(p.map(s=>[s.event.id,s.col,s.columns])).toEqual([['A',0,2],['B',1,2],['C',1,2],['D',0,1]]);
});
test('Cross-midnight events split into date-specific segments and touching midnight is not duplicated',()=>{
 const e=event('overnight',dt(21,23),dt(22,1,30));
 expect(segmentsForDay([e],dt(21))[0]).toMatchObject({startMinute:1380,endMinute:1440,endsAfter:true});
 expect(segmentsForDay([e],dt(22))[0]).toMatchObject({startMinute:0,endMinute:90,startsBefore:true});
 expect(segmentsForDay([event('end midnight',dt(21,23),dt(22))],dt(22))).toHaveLength(0);
});
test('Stats clip durations to selected week, preserve task counts, and skip malformed data',()=>{
 const e=event('work',dt(20,23),dt(21,1),'task');
 expect(periodStats([e,event('bad',dt(22,12),dt(22,9))],dt(21),'week')).toEqual({count:1,minutes:60,taskCount:1,conflictCount:0});
 expect(formatDuration(90)).toBe('1h 30m');expect(formatDuration(0)).toBe('0h');
 expect(dayKey(addDays(new Date(2026,11,31),1))).toBe('2027-01-01');
});

test('drag moves across week columns in 15 minute deltas while preserving duration',()=>{
 const e=event('A',dt(21,10,37),dt(21,11,37));
 expect(snappedTimeRange(e,'move',dt(21),645,dt(22),674)).toEqual({start:dt(22,11,7),end:dt(22,12,7)});
});
test('resize only changes one endpoint and cannot invert or shorten below 15 minutes',()=>{
 const e=event('A',dt(21,10,30),dt(21,11,30));
 expect(snappedTimeRange(e,'resize-start',dt(21),630,dt(21),660)).toEqual({start:dt(21,11),end:dt(21,11,30)});
 expect(snappedTimeRange(e,'resize-end',dt(21),690,dt(21),720)).toEqual({start:dt(21,10,30),end:dt(21,12)});
 expect(snappedTimeRange(e,'resize-end',dt(21),690,dt(21),600)).toEqual({start:dt(21,10,30),end:dt(21,10,45)});
 expect(snappedTimeRange(e,'resize-start',dt(21),630,dt(21),750)).toEqual({start:dt(21,11,15),end:dt(21,11,30)});
});
test('conflicts include all categories, flag both sides and exclude adjacent and self',()=>{
 const a=event('A',dt(21,10),dt(21,11)),b=event('B',dt(21,10,30),dt(21,12)),c={...event('C',dt(21,12),dt(21,13)),conflict:true};
 expect(conflictingEvents(a,[a,b,c]).map(e=>e.id)).toEqual(['B']);
 expect(withConflictFlags([a,b,c]).map(e=>e.conflict)).toEqual([true,true,false]);
});
