import {habitStats,habitSuggestions,monthCells} from './habitMath';

const habit={id:'h',name:'Read',minutes:20,startedOn:'2026-12-01',archived:false};
test('streak counts unique actual consecutive check-ins, not future or other habits',()=>{
 const rows=['2026-12-20','2026-12-21','2026-12-23','2026-12-24','2026-12-25','2026-12-25','2026-12-30'].map(day=>({habitId:'h',day}));
 rows.push({habitId:'other',day:'2026-12-26'});
 expect(habitStats(rows,'h','2026-12-26')).toMatchObject({current:3,best:3,total:5});
 expect(habitStats(rows,'h','2026-12-27').current).toBe(0);
});
test('habit month aligns Monday-first, includes leap day',()=>{
 const cells=monthCells(new Date(2024,1,1));
 expect(cells.slice(0,4)).toEqual([null,null,null,'2024-02-01']);
 expect(cells[cells.length-1]).toBe('2024-02-29');
});
test('habit proposals do not overlap existing or other proposed events and skip completed/planned habits',()=>{
 const now=new Date(2026,11,27,9,0),today='2026-12-27';
 const existing=[{title:'Meeting',start:new Date(2026,11,27,9,0),end:new Date(2026,11,27,10,0)}];
 const proposed=habitSuggestions([habit,{...habit,id:'h2',name:'Walk'},{...habit,id:'h3',name:'Draw'}],[{habitId:'h3',day:today}],existing,now,today);
 expect(proposed.map(e=>e.title)).toEqual(['Read','Walk']);
 expect(new Date(proposed[0].start).getHours()).toBe(10);
 expect(+new Date(proposed[1].start)).toBeGreaterThanOrEqual(+new Date(proposed[0].end));
 expect(habitSuggestions([habit],[],[...existing,...proposed],now,today)).toEqual([]);
 expect(habitSuggestions([habit],[],[],new Date(2026,11,27,20,50),today)).toEqual([]);
});
