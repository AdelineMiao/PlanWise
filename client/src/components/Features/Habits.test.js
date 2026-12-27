import React from 'react';
import {render,screen,fireEvent,within} from '@testing-library/react';
import { HabitPanel,HabitDialog } from './Habits';
const today='2026-12-27';
const habit={id:'h1',name:'Read',minutes:20,startedOn:'2026-12-01',archived:false};
const store=()=>({habits:[habit],checkins:[{habitId:'h1',day:'2026-12-26'}],loading:false,busy:false,error:'',add:jest.fn(),archive:jest.fn(),toggle:jest.fn(),reload:jest.fn()});
test('habit panel supports quick presets, custom entry and explicit daily check-ins',()=>{
 const data=store(),open=jest.fn();render(<HabitPanel store={data} today={today} onOpen={open}/>);
 fireEvent.click(screen.getByRole('button',{name:'Mark today complete: Read'}));expect(data.toggle).toHaveBeenCalledWith('h1',today);
 fireEvent.click(screen.getByRole('button',{name:/Walk 20 min/}));expect(data.add).toHaveBeenCalledWith({name:'Walk',minutes:20});
 fireEvent.click(screen.getByRole('button',{name:/Custom habit/}));
 fireEvent.change(screen.getByLabelText('Habit name'),{target:{value:'Photography'}});
 fireEvent.click(screen.getByRole('button',{name:'Add habit'}));expect(data.add).toHaveBeenCalledWith({name:'Photography',minutes:20});
 fireEvent.click(screen.getByRole('button',{name:/Read 20 min/}));expect(open).toHaveBeenCalledWith('h1');
});
test('streak month reflects real dates, future check-ins are disabled and Escape closes the dialog',()=>{
 const data=store(),close=jest.fn();render(<HabitDialog store={data} today={today} initialId="h1" onClose={close}/>);
 const dialog=screen.getByRole('dialog');expect(within(dialog).getByRole('heading',{name:/1-day streak/})).toBeTruthy();
 expect(within(dialog).getByRole('button',{name:/December 26, 2026, completed/}).getAttribute('aria-pressed')).toBe('true');
 expect(within(dialog).getByRole('button',{name:'December 28, 2026'}).disabled).toBe(true);
 fireEvent.click(within(dialog).getByRole('button',{name:'December 27, 2026'}));expect(data.toggle).toHaveBeenCalledWith('h1',today);
 fireEvent.click(within(dialog).getByRole('button',{name:'Previous habit month'}));expect(within(dialog).getByText('November 2026')).toBeTruthy();
 fireEvent.keyDown(document,{key:'Escape'});expect(close).toHaveBeenCalled();
});
