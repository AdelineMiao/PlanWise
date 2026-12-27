import React from 'react';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import TodayPlan from './TodayPlan';
import api from '../../Services/openAIservice';
import {summarizeOura} from './ouraContext';
import {journalDay,shiftDay} from './journalData';
jest.mock('../../Services/openAIservice',()=>({__esModule:true,default:{getPlanningProfile:jest.fn(),savePlanningProfile:jest.fn(),deletePlanningProfile:jest.fn(),getDailySuggestions:jest.fn(),ouraStatus:jest.fn(),ouraDaily:jest.fn()}}));
beforeEach(()=>{jest.clearAllMocks();api.getDailySuggestions.mockResolvedValue({summary:'Study for your exam',scheduled_events:[]});api.getPlanningProfile.mockResolvedValue({profile:null});});
test('first time conversation saves goals and generates immediately with zero journal days',async()=>{
  api.savePlanningProfile.mockImplementation(async profile=>({profile}));
  render(<TodayPlan events={[]} journalEntries={[]} membership="premium" onAddEvents={jest.fn()}/>);
  const first=await screen.findByRole('textbox',{name:'What are you working toward right now?'});
  fireEvent.change(first,{target:{value:'Prepare for my statistics exam'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  fireEvent.change(screen.getByRole('textbox',{name:'Any upcoming deadlines or dates I should know about?'}),{target:{value:'Friday'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  fireEvent.change(screen.getByRole('textbox',{name:'What does a good day look like for you?'}),{target:{value:'Study in mornings'}});
  fireEvent.click(screen.getByRole('button',{name:'Start my plan'}));
  await screen.findByText('Study for your exam');
  expect(api.savePlanningProfile).toHaveBeenCalledWith({goals:'Prepare for my statistics exam',deadlines:'Friday',routine:'Study in mornings'});
  expect(api.getDailySuggestions).toHaveBeenCalledWith({events:[],today:journalDay()});
});
test('Oura history stays separate from the AI request and is only fetched when requested',async()=>{
  api.getPlanningProfile.mockResolvedValue({profile:{goals:'Study',deadlines:'',routine:''}});
  api.ouraStatus.mockResolvedValue({connected:true});
  api.ouraDaily.mockResolvedValue({days:[{day:journalDay(),readinessScore:79,workouts:[{durationSeconds:1800}]}],availability:{workout:'available'}});
  render(<TodayPlan events={[]} membership="premium" onAddEvents={jest.fn()}/>);
  await screen.findByText('Your goals');
  expect(api.ouraDaily).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Show history'}));
  await screen.findByText('79');
  fireEvent.click(screen.getByRole('button',{name:'Generate plan'}));
  await screen.findByText('Study for your exam');
  await waitFor(()=>expect(api.getDailySuggestions).toHaveBeenCalledWith({events:[],today:journalDay()}));
  expect(JSON.stringify(api.getDailySuggestions.mock.calls)).not.toContain('79');
});
test('historical averages use only available preceding days, not the selected day',()=>{
  const today=journalDay();
  const result=summarizeOura([{day:shiftDay(today,-1),readinessScore:80},{day:shiftDay(today,-2),readinessScore:null},{day:today,readinessScore:60}],today);
  expect(result.readinessAverage).toBe(80);expect(result.readinessDays).toBe(1);
});

test('Today Plan proposes a hobby in open time and waits for explicit calendar confirmation',async()=>{
  jest.useFakeTimers().setSystemTime(new Date(2026,11,27,10,0));
  try{
    api.getPlanningProfile.mockResolvedValue({profile:{goals:'Study',deadlines:'',routine:''}});
    api.getDailySuggestions.mockResolvedValue({summary:'Plan today',scheduled_events:[{title:'Study',start:new Date(2026,11,27,10,15).toISOString(),end:new Date(2026,11,27,11,15).toISOString()}]});
    const add=jest.fn().mockResolvedValue([]);
    const store={habits:[{id:'h',name:'Read',minutes:20,startedOn:'2026-12-27',archived:false}],checkins:[],loading:false,busy:false,error:'',toggle:jest.fn(),add:jest.fn(),archive:jest.fn(),reload:jest.fn()};
    render(<TodayPlan events={[]} membership="premium" onAddEvents={add} habitStore={store} onOpenHabits={jest.fn()}/>);
    await screen.findByText('Your goals');
    fireEvent.click(screen.getByRole('button',{name:'Generate plan'}));
    await screen.findByText('Plan today');
    expect(screen.getByText('Daily habit · check in when completed.')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Add selected to Calendar'}));
    await waitFor(()=>expect(add).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({title:'Read',habitId:'h',start:new Date(2026,11,27,11,15).toISOString()})])));
    expect(store.toggle).not.toHaveBeenCalled();
  }finally{jest.useRealTimers();}
});
