import React, {useState} from 'react';
import {render,screen,fireEvent,within,waitFor} from '@testing-library/react';
import CalendarWorkspace from './CalendarWorkspace';
const date=new Date(2026,11,21);
const category={id:'c1',name:'Homework',color:'#8974D5'};
const event={categoryId:'c1',id:'e1',title:'Design review',start:new Date(2026,11,21,10,30),end:new Date(2026,11,21,11,30),kind:'event',priority:'medium'};
function Fixture({onAdd=jest.fn(),onDelete=jest.fn(),onSaveCategory=jest.fn(),onDeleteCategory=jest.fn(),onAssignCategory=jest.fn()}) {
 const [day,setDate]=useState(date),[view,setView]=useState('week'),[chatOpen,setChatOpen]=useState(true);
 return <CalendarWorkspace user={{firstName:'Adeline'}} events={[event]} categories={[category,{id:'c2',name:'Deadline',color:'#D9926F'}]} date={day} view={view} setDate={setDate} setView={setView}
   learnedDays={2} membership="lifetime" chatOpen={chatOpen} toggleChat={()=>setChatOpen(o=>!o)} onAdd={onAdd} onDelete={onDelete} onClear={()=>{}} onSaveCategory={onSaveCategory} onDeleteCategory={onDeleteCategory} onAssignCategory={onAssignCategory} busy={false}/>;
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
