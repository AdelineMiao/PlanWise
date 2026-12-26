import React from 'react';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import DailyJournal from './DailyJournal';
import {journalDay,calendarSummary} from './journalData';
import api from '../../Services/openAIservice';
jest.mock('../../Services/openAIservice',()=>({__esModule:true,default:{ouraStatus:jest.fn(),ouraConnect:jest.fn(),ouraComplete:jest.fn(),ouraDaily:jest.fn(),ouraDisconnect:jest.fn(),journalReflect:jest.fn()}}));
const today=journalDay();
beforeEach(()=>{jest.clearAllMocks();api.ouraStatus.mockResolvedValue({configured:true,connected:false});});
test('missing measurements are not fabricated; manual journal works without Oura',async()=>{
  const save=jest.fn().mockResolvedValue();
  render(<DailyJournal entries={[]} events={[]} onSave={save}/>);
  await screen.findByText('Not connected');
  expect(screen.getAllByText('No data').length).toBe(3);
  fireEvent.change(screen.getByRole('textbox',{name:'Your daily reflection'}),{target:{value:'A productive day'}});
  fireEvent.click(screen.getByRole('button',{name:'Save without AI'}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({date:today,reflection:'A productive day'})));
  await screen.findByText('Saved to your journal.');
  expect(api.journalReflect).not.toHaveBeenCalled();
});
test('connected data syncs and is excluded from AI messages and saved journal',async()=>{
  api.ouraStatus.mockResolvedValue({configured:true,connected:true});
  api.ouraDaily.mockResolvedValue({days:[{day:today,sleepScore:82,readinessScore:86,activityScore:73,steps:8123,sleepSeconds:27000,hrv:41,restingHeartRate:56}],syncedAt:new Date().toISOString()});
  api.journalReflect.mockResolvedValue({reply:'Nice work.',draft:{reflection:'Finished my project'}});
  const save=jest.fn().mockResolvedValue();
  render(<DailyJournal entries={[]} events={[]} onSave={save}/>);
  await screen.findByText('8,123');
  expect(screen.getByText('86')).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox',{name:'Your daily reflection'}),{target:{value:'Finished my project'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  await screen.findByText('Nice work.');
  expect(api.journalReflect).toHaveBeenCalledWith([{role:'user',text:'Finished my project'}]);
  await screen.findByText('Saved to your journal.');
  await waitFor(()=>expect(save).toHaveBeenCalled());
  expect(save.mock.calls[0][0]).not.toHaveProperty('sleepScore');
  expect(save.mock.calls[0][0].reflection).toEqual('Finished my project');
  expect(screen.queryByText('Review and use draft')).toBeNull();
});
test('returning from OAuth completes connection then starts first sync automatically',async()=>{
  window.history.replaceState(null,'','/#oura_callback=1&oura_code=test-code&oura_state=test-state');
  api.ouraComplete.mockResolvedValue({connected:true});
  api.ouraDaily.mockResolvedValue({days:[{day:today,sleepScore:82,readinessScore:91,activityScore:73,steps:4321}],syncedAt:new Date().toISOString()});
  render(<DailyJournal entries={[]} events={[]} onSave={jest.fn()}/>);
  try {
    await screen.findByText('4,321');
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(api.ouraComplete).toHaveBeenCalledWith('test-code','test-state');
    expect(api.ouraDaily).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('');
  } finally {
    window.history.replaceState(null,'','/');
  }
});
test('calendar time counts overlap only once and does not claim completion',()=>{
  const a=new Date(today+'T10:00:00'),b=new Date(today+'T11:00:00'),c=new Date(today+'T12:00:00');
  expect(calendarSummary([{start:a,end:c},{start:b,end:c}],today).minutes).toEqual(120);
});

test('AI failure still autosaves the independently entered note',async()=>{
  api.journalReflect.mockRejectedValue(new Error('offline'));
  const save=jest.fn().mockResolvedValue();
  render(<DailyJournal entries={[]} events={[]} onSave={save}/>);
  await screen.findByText('Not connected');
  fireEvent.change(screen.getByRole('textbox',{name:'Your daily reflection'}),{target:{value:'I went to the library'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  await screen.findByText('Saved to your journal.');
  expect(save).toHaveBeenCalledWith(expect.objectContaining({reflection:'I went to the library',energy:null}));
});
test('workout and stress display without appearing in the saved entry',async()=>{
  api.ouraStatus.mockResolvedValue({configured:true,connected:true});
  api.ouraDaily.mockResolvedValue({days:[{day:today,stressSeconds:3600,recoverySeconds:900,workouts:[{activity:'walking',durationSeconds:1800}]}],availability:{stress:'available',workout:'available'}});
  const save=jest.fn().mockResolvedValue();
  render(<DailyJournal onSave={save}/>);
  await screen.findByText('walking');
  expect(screen.getByText('1h 00m')).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox',{name:'Your daily reflection'}),{target:{value:'A nice day'}});
  fireEvent.click(screen.getByRole('button',{name:'Save without AI'}));
  await screen.findByText('Saved to your journal.');
  expect(save.mock.calls[0][0]).not.toHaveProperty('workouts');
  expect(save.mock.calls[0][0]).not.toHaveProperty('stressSeconds');
});

test('successive chat turns append to prior notes and save structured information directly',async()=>{
  api.journalReflect.mockResolvedValueOnce({reply:'Nice work!',draft:{completed:'Finished homework'}}).mockResolvedValueOnce({reply:'Noted.',draft:{tomorrowFocus:'Study the next chapter'}});
  const save=jest.fn().mockResolvedValue();
  render(<DailyJournal entries={[{date:today,reflection:'An earlier note'}]} onSave={save}/>);
  await screen.findByText('Not connected');
  const input=screen.getByRole('textbox',{name:'Your daily reflection'});
  fireEvent.change(input,{target:{value:'Finished homework'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  await screen.findByText('Saved to your journal.');
  fireEvent.change(input,{target:{value:'Tomorrow I will study the next chapter'}});
  fireEvent.click(screen.getByRole('button',{name:'Send ↑'}));
  await waitFor(()=>expect(save).toHaveBeenCalledTimes(2));
  expect(save.mock.calls[1][0]).toMatchObject({completed:'Finished homework',tomorrowFocus:'Study the next chapter',reflection:'An earlier note\n\nFinished homework\n\nTomorrow I will study the next chapter'});
});
