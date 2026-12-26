import React from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../../App';
import HomePage from '../HomePage';
import SmartEventEntryHeader from '../Features/SmartEventEntryHeader';
import data from './changelogData.json';

jest.mock('../../Services/supabase', () => ({ supabase: null }));
jest.mock('../../Services/openAIservice', () => ({ __esModule: true, default: {} }));
jest.mock('../Features/SmartEventEntry', () => () => null);
jest.mock('../Admin/AdminDashboard', () => () => null);
jest.mock('../Payment/PaymentPage', () => () => null);
jest.mock('../Payment/PaymentSuccess', () => () => null);

afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); });

test('changelog works as a public route with no auth or database configured', () => {
  window.history.replaceState({}, '', '/changelog');
  render(<App />);
  expect(screen.getByRole('heading', { level: 1, name: 'Changelog' })).toBeTruthy();
  expect(screen.queryByText(/cloud setup is incomplete/)).toBeNull();
  expect(document.title).toBe('Changelog | PlanWise');
  expect(screen.getAllByRole('article')).toHaveLength(data.entries.length);
  expect(screen.getByText('Internal · separate branch')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Project foundation' })).toBeTruthy();
  expect(screen.getByText('Milestones reflect Git history in UTC+8, rather than confirmed production release dates. Internal testing work is marked separately.')).toBeTruthy();
  const articles = screen.getAllByRole('article');
  expect(within(articles[0]).getByRole('heading', { name: 'Conversational journal and goal-based Today Plan' })).toBeTruthy();
});

test('filters categories, supports overlapping updates and searches across historical details', () => {
  window.history.replaceState({}, '', '/changelog');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Journal & Oura' }));
  expect(screen.getByRole('heading', { name: 'Conversational journal and goal-based Today Plan' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Project foundation' })).toBeNull();
  const search = screen.getByRole('searchbox', { name: 'Search updates' });
  fireEvent.change(search, { target: { value: 'Workout' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  fireEvent.change(search, { target: { value: 'not a known feature' } });
  expect(screen.getByRole('heading', { name: 'No matching updates' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show all updates' }));
  expect(screen.getAllByRole('article')).toHaveLength(data.entries.length);
});

test('homepage and signed-in header expose accessible changelog links', () => {
  const home = render(<MemoryRouter><HomePage /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'What’s new?' }).getAttribute('href')).toBe('/changelog');
  expect(screen.getByRole('link', { name: 'Changelog' }).getAttribute('href')).toBe('/changelog');
  home.unmount();
  render(<MemoryRouter><SmartEventEntryHeader user={{ firstName:'Test' }} membership="basic" currentFeature="calendar" onFeatureChange={jest.fn()} logoutUser={jest.fn()} /></MemoryRouter>);
  const link = screen.getByRole('link', { name: 'Changelog' });
  expect(link.getAttribute('href')).toBe('/changelog');
  expect(link.getAttribute('target')).toBe('_blank');
});
