import React, {useState} from 'react';
import {render,screen,fireEvent,within,waitFor} from '@testing-library/react';
import CalendarWorkspace from './CalendarWorkspace';
const date=new Date(2026,11,21);
const category={id:'c1',name:'Homework',color:'#8974D5'};
const event={categoryId:'c1',id:'e1',title:'Design review',start:new Date(2026,11,21,10,30),end:new Date(2026,11,21,11,30),kind:'event',priority:'medium'};
function Fixture({onAdd=jest.fn(),onDelete=jest.fn(),onSaveCategory=jest.fn(),onDeleteCategory=jest.fn(),onAssignCategory=jest.fn(),onReschedule=jest.fn(async()=>({status:'saved'})),events=[event]}) {
 const [day,setDate]=useState(date),[view,setView]=useState('week'),[chatOpen,setChatOpen]=useState(true);
 return <CalendarWorkspace user={{firstName:'Adeline'}} events={events} categories={[category,{id:'c2',name:'Deadline',color:'#D9926F'}]} date={day} view={view} setDate={setDate} setView={setView}
   learnedDays={2} membership="lifetime" chatOpen={chatOpen} toggleChat={()=>setChatOpen(o=>!o)} onAdd={onAdd} onDelete={onDelete} onClear={()=>{}} onSaveCategory={onSaveCategory} onDeleteCategory={onDeleteCategory} onAssignCategory={onAssignCategory} onReschedule={onReschedule} busy={false}/>;
}
test('Week and month and day views are navigable, appointment filter works',()=>{
 render(<Fixture/>);
 expect(screen.getByLabelText('Weekly time grid')).toBeTruthy();
 fireEvent.click(screen.getByLabelText('Homework'));
 expect(screen.queryByRole('button',{name:/Design review ·/})).toBeNull();
 fireEvent.click(screen.getByLabelText('Homework'));
 expect(screen.getByRole('button',{name:/Design review ·/})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Month',exact:true}));expect(screen.queryByLabelText('Weekly time grid')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Day',exact:true}));expect(screen.getByLabelText('Daily time grid')).toBeTruthy();
 fireEvent.click(screen.getByLabelText('Next day'));expect(screen.queryByRole('button',{name:/Design review ·/})).toBeNull();
});
test('New event submits validated local timestamps without invoking AI',async()=>{
 const save=jest.fn(async()=>{});render(<Fixture onAdd={save}/>);
 fireEvent.click(screen.getByRole('button',{name:/New event/}));
 const dialog=screen.getByRole('dialog',{name:'New event'});
 fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'Focus session'}});
 fireEvent.change(within(dialog).getByLabelText('Starts'),{target:{value:'2026-12-21T13:00'}});
 fireEvent.change(within(dialog).getByLabelText('Ends'),{target:{value:'2026-12-21T14:00'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Add to calendar'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({title:'Focus session',start:new Date(2026,11,21,13),end:new Date(2026,11,21,14),source:'user'})));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
});
test('Event detail deletion requires a second explicit confirmation',async()=>{
 const remove=jest.fn(async()=>{});render(<Fixture onDelete={remove}/>);
 fireEvent.click(screen.getByRole('button',{name:/Design review ·/}));
 const dialog=screen.getByRole('dialog',{name:'Event details'});
 fireEvent.click(within(dialog).getByRole('button',{name:'Delete event'}));
 expect(remove).not.toHaveBeenCalled();
 fireEvent.click(within(dialog).getByRole('button',{name:'Delete',exact:true}));
 await waitFor(()=>expect(remove).toHaveBeenCalledWith('e1'));
});

test('Category editor creates a user-selected label and color',async()=>{
 const save=jest.fn(async()=>{});render(<Fixture onSaveCategory={save}/>);
 fireEvent.click(screen.getByRole('button',{name:'Add category',exact:true}));
 const modal=screen.getByRole('dialog',{name:'New category'});
 fireEvent.change(within(modal).getByLabelText('Category name'),{target:{value:'  Study group  '}});
 fireEvent.click(within(modal).getByRole('button',{name:'Color 2',exact:true}));
 fireEvent.click(within(modal).getByRole('button',{name:'Save category'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(null,{name:'Study group',color:'#5D9CA7'}));
});
test('Rename and recolor an existing category without changing its ID',async()=>{
 const save=jest.fn(async()=>{});render(<Fixture onSaveCategory={save}/>);
 fireEvent.click(screen.getByRole('button',{name:'Edit Homework'}));
 const modal=screen.getByRole('dialog',{name:'Edit category'});
 fireEvent.change(within(modal).getByLabelText('Category name'),{target:{value:'Assignments'}});
 fireEvent.click(within(modal).getByRole('button',{name:'Color 3',exact:true}));
 fireEvent.click(within(modal).getByRole('button',{name:'Save category'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith('c1',{name:'Assignments',color:'#D9926F'}));
});
test('Category duplicate is rejected and delete needs confirmation',async()=>{
 const save=jest.fn(),remove=jest.fn(async()=>{});render(<Fixture onSaveCategory={save} onDeleteCategory={remove}/>);
 fireEvent.click(screen.getByRole('button',{name:'Edit Homework'}));
 const modal=screen.getByRole('dialog',{name:'Edit category'});
 fireEvent.change(within(modal).getByLabelText('Category name'),{target:{value:' deadline '}});
 fireEvent.click(within(modal).getByRole('button',{name:'Save category'}));
 expect(within(modal).getByRole('alert').textContent).toMatch(/already exists/);
 expect(save).not.toHaveBeenCalled();
 fireEvent.click(within(modal).getByRole('button',{name:'Delete category'}));
 expect(remove).not.toHaveBeenCalled();
 expect(within(modal).getByText(/events will be kept in Uncategorized/)).toBeTruthy();
 fireEvent.click(within(modal).getByRole('button',{name:'Delete category'}));
 await waitFor(()=>expect(remove).toHaveBeenCalledWith('c1'));
});
test('Existing event can be reassigned from Homework to Deadline',async()=>{
 const assign=jest.fn(async()=>{});render(<Fixture onAssignCategory={assign}/>);
 fireEvent.click(screen.getByRole('button',{name:/Design review ·/}));
 const dialog=screen.getByRole('dialog',{name:'Event details'});
 fireEvent.change(within(dialog).getByLabelText('Category'),{target:{value:'c2'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Save category'}));
 await waitFor(()=>expect(assign).toHaveBeenCalledWith('e1','c2'));
});

const second={...event,id:'e2',categoryId:'c2',title:'Team call',start:new Date(2026,11,21,13),end:new Date(2026,11,21,14)};
function editTime(start,end){
 fireEvent.click(screen.getByRole('button',{name:/Design review ·/}));
 const dialog=screen.getByRole('dialog',{name:'Event details'});
 fireEvent.click(within(dialog).getByRole('button',{name:'Edit time'}));
 fireEvent.change(within(dialog).getByLabelText('Start time'),{target:{value:start}});
 fireEvent.change(within(dialog).getByLabelText('End time'),{target:{value:end}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Save time'}));
}
test('editing time saves exact timestamps when no conflict',async()=>{
 const save=jest.fn(async()=>({status:'saved'}));render(<Fixture onReschedule={save}/>);
 editTime('2026-12-21T12:00','2026-12-21T13:00');
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'e1'}),new Date(2026,11,21,12),new Date(2026,11,21,13),[]));
 await screen.findByText('Calendar time updated.');
});
test('hidden category still triggers conflict; cancel keeps original, confirm acknowledges',async()=>{
 const save=jest.fn(async()=>({status:'saved'}));render(<Fixture events={[event,second]} onReschedule={save}/>);
 fireEvent.click(screen.getByLabelText('Deadline'));
 editTime('2026-12-21T13:00','2026-12-21T14:00');
 let dialog=screen.getByRole('dialog',{name:'Schedule conflict'});
 expect(within(dialog).getByText('Team call')).toBeTruthy();expect(save).not.toHaveBeenCalled();
 fireEvent.click(within(dialog).getByRole('button',{name:'Cancel'}));
 expect(save).not.toHaveBeenCalled();
 editTime('2026-12-21T13:00','2026-12-21T14:00');
 dialog=screen.getByRole('dialog',{name:'Schedule conflict'});
 fireEvent.click(within(dialog).getByRole('button',{name:'Move anyway'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'e1'}),new Date(2026,11,21,13),new Date(2026,11,21,14),['e2']));
 await screen.findByText('Calendar time updated.');
});
test('a concurrent cloud conflict is presented before a second save',async()=>{
 const save=jest.fn().mockResolvedValueOnce({status:'conflict',conflicts:[{...second,start:second.start.toISOString(),end:second.end.toISOString()}]}).mockResolvedValueOnce({status:'saved'});
 render(<Fixture onReschedule={save}/>);
 editTime('2026-12-21T13:00','2026-12-21T14:00');
 const dialog=await screen.findByRole('dialog',{name:'Schedule conflict'});
 expect(within(dialog).getByText('Team call')).toBeTruthy();
 fireEvent.click(within(dialog).getByRole('button',{name:'Move anyway'}));
 await waitFor(()=>expect(save).toHaveBeenCalledTimes(2));
 expect(save.mock.calls[1][3]).toEqual(['e2']);
 await screen.findByText('Calendar time updated.');
});
function pointer(type,target,x,y){
 const e=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,buttons:type==='pointerup'?0:1});
 Object.defineProperties(e,{pointerId:{value:1},pointerType:{value:'mouse'},isPrimary:{value:true}});
 fireEvent(target,e);
}
function mockGeometry(){
 const grid=screen.getByLabelText('Weekly time grid');
 const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 grid.getBoundingClientRect=()=>rect(0,0,760,600);
 [...grid.querySelectorAll('[data-calendar-day]')].forEach((col,i)=>{col.getBoundingClientRect=()=>rect(52+i*100,-370,100,1440);});
}
test('pointer drag previews and saves a new date without changing event duration',async()=>{
 const save=jest.fn(async()=>({status:'saved'}));render(<Fixture onReschedule={save}/>);mockGeometry();
 const card=screen.getByRole('button',{name:/Design review ·/});
 pointer('pointerdown',card,100,267);pointer('pointermove',window,200,297);
 expect(screen.getByText(/No conflicts/)).toBeTruthy();
 pointer('pointerup',window,200,297);
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'e1'}),new Date(2026,11,22,11),new Date(2026,11,22,12),[]));
});
test('bottom handle resizes duration and Escape cancels a later drag',async()=>{
 const save=jest.fn(async()=>({status:'saved'}));render(<Fixture onReschedule={save}/>);mockGeometry();
 const handle=screen.getByRole('button',{name:'Resize end of Design review'});
 pointer('pointerdown',handle,100,318);pointer('pointermove',window,100,348);pointer('pointerup',window,100,348);
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({id:'e1'}),new Date(2026,11,21,10,30),new Date(2026,11,21,12),[]));
 await screen.findByText('Calendar time updated.');
 save.mockClear();
 pointer('pointerdown',screen.getByRole('button',{name:/Design review ·/}),100,267);pointer('pointermove',window,200,267);
 fireEvent.keyDown(window,{key:'Escape'});pointer('pointerup',window,200,267);expect(save).not.toHaveBeenCalled();
});
