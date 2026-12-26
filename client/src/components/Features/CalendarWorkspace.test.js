import React, {useState} from 'react';
import {render,screen,fireEvent,within,waitFor} from '@testing-library/react';
import CalendarWorkspace from './CalendarWorkspace';
const date=new Date(2026,11,21);
const event={id:'e1',title:'Design review',start:new Date(2026,11,21,10,30),end:new Date(2026,11,21,11,30),kind:'event',priority:'medium'};
function Fixture({onAdd=jest.fn(),onDelete=jest.fn()}) {
 const [day,setDate]=useState(date),[view,setView]=useState('week'),[chatOpen,setChatOpen]=useState(true);
 return <CalendarWorkspace user={{firstName:'Adeline'}} events={[event]} date={day} view={view} setDate={setDate} setView={setView}
   learnedDays={2} membership="lifetime" chatOpen={chatOpen} toggleChat={()=>setChatOpen(o=>!o)} onAdd={onAdd} onDelete={onDelete} onClear={()=>{}} busy={false}/>;
}
test('Week and month and day views are navigable, appointment filter works',()=>{
 render(<Fixture/>);
 expect(screen.getByLabelText('Weekly time grid')).toBeTruthy();
 fireEvent.click(screen.getByLabelText('Appointments'));
 expect(screen.queryByRole('button',{name:/Design review ·/})).toBeNull();
 fireEvent.click(screen.getByLabelText('Appointments'));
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
