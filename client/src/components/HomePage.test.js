import React from 'react';
import {render,screen,fireEvent} from '@testing-library/react';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import HomePage from './HomePage';
import SmartEventEntryHeader from './Features/SmartEventEntryHeader';

test('interactive public demo adds a conflict-free hobby and checks it off without signing in',()=>{
 render(<MemoryRouter><HomePage/></MemoryRouter>);
 expect(screen.getByRole('link',{name:/Login/}).getAttribute('href')).toBe('/login');
 fireEvent.click(screen.getByRole('button',{name:'Read a book'}));
 fireEvent.click(screen.getByRole('button',{name:/Find time & add to calendar/}));
 expect(screen.getByRole('status').textContent).toContain('10:00–10:20');
 const task=screen.getByRole('button',{name:/10:00 Read a book/});
 fireEvent.click(task);expect(task.getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'Habits'}));
 expect(screen.getByRole('button',{name:/Read a book.*Completed/}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'Reset demo'}));expect(screen.queryByRole('button',{name:/10:00 Read a book/})).toBeNull();
});
test('workspace brand opens landing page and existing user can reopen workspace',()=>{
 const user={id:'test',firstName:'Adeline'};
 render(<MemoryRouter initialEntries={['/smart-event-entry']}><Routes><Route path="/" element={<HomePage user={user}/>}/><Route path="/smart-event-entry" element={<SmartEventEntryHeader user={user} membership="lifetime" currentFeature="calendar" onFeatureChange={jest.fn()} logoutUser={jest.fn()}/>}/></Routes></MemoryRouter>);
 fireEvent.click(screen.getByRole('link',{name:'PlanWise home'}));expect(screen.getByRole('heading',{name:/Make time for what matters/})).toBeTruthy();
 fireEvent.click(screen.getByRole('link',{name:/Open workspace/}));expect(screen.getByRole('navigation',{name:'PlanWise sections'})).toBeTruthy();
});
