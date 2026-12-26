import React from 'react';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import App from '../../App';
import CreateAccount from '../Auth/CreateAccount';
import HomePage from '../HomePage';
import {LEGAL_VERSION,SUPPORT_EMAIL} from './LegalPage';
import {supabase} from '../../Services/supabase';

jest.mock('../../Services/supabase',()=>({supabase:null}));
jest.mock('../../Services/openAIservice',()=>({__esModule:true,default:{}}));
jest.mock('../Features/SmartEventEntry',()=>()=>null);
jest.mock('../Admin/AdminDashboard',()=>()=>null);
jest.mock('../Payment/PaymentPage',()=>()=>null);
jest.mock('../Payment/PaymentSuccess',()=>()=>null);

afterEach(()=>{cleanup();window.history.replaceState({},'','/');});
test.each([['/privacy','Privacy Policy'],['/terms','Terms of Service']])('legal route %s works without a configured cloud account', (path,title)=>{
  expect(supabase).toBeNull();
  window.history.replaceState({},'',path);
  render(<App/>);
  expect(screen.getByRole('heading',{name:title,level:1})).toBeTruthy();
  expect(screen.queryByText(/PlanWise cloud setup is incomplete/)).toBeNull();
  expect(screen.getAllByRole('link',{name:SUPPORT_EMAIL})[0].getAttribute('href')).toEqual('mailto:'+SUPPORT_EMAIL);
});
test('privacy describes Oura deletion, credential storage and AI exclusion',()=>{
  window.history.replaceState({},'','/privacy');
  render(<App/>);
  expect(screen.getByText(/within 72 hours/)).toBeTruthy();
  expect(screen.getByText(/We do not sell Oura data/)).toBeTruthy();
  expect(screen.getByText(/not written to the PlanWise journal database/)).toBeTruthy();
});
test('homepage and signup expose legal links and consent is explicit',()=>{
  const home=render(<MemoryRouter><HomePage/></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Privacy Policy'}).getAttribute('href')).toBe('/privacy');
  expect(screen.getByRole('link',{name:'Terms of Service'}).getAttribute('href')).toBe('/terms');
  home.unmount();
  render(<MemoryRouter><CreateAccount loginUser={()=>{}}/></MemoryRouter>);
  const checkbox=screen.getByRole('checkbox',{name:/Accept Terms of Service/});
  expect(checkbox.checked).toBe(false);
  expect(checkbox.required).toBe(true);
  fireEvent.click(checkbox);
  expect(checkbox.checked).toBe(true);
  expect(screen.getAllByRole('link',{name:'Privacy Policy'})[0].getAttribute('target')).toBe('_blank');
  expect(LEGAL_VERSION).toBe('2026-12-27');
});
