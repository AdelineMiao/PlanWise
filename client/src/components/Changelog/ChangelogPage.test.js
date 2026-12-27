import React from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import App from '../../App';
import ChangelogPage from './ChangelogPage';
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
  expect(screen.getByText(/Separate internal QA tooling tests/)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'PlanWise foundation' })).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Jump to version' })).toBeTruthy();
  const articles = screen.getAllByRole('article');
  expect(within(articles[0]).getByRole('heading', { name: data.entries[0].title })).toBeTruthy();
  expect(within(articles[0]).getByText(data.entries[0].version)).toBeTruthy();
  expect(within(articles[articles.length - 1]).getByText('v1.0')).toBeTruthy();
  expect(articles.map(article => article.querySelector('.change-version > span').textContent)).toEqual(data.entries.map(entry => entry.version));
  expect(document.querySelector('.change-feed time')).toBeNull();
  expect(screen.queryByText(/Dec 27, 2026|April 2025|UTC\+8/)).toBeNull();
});

test('filters categories, supports overlapping updates and searches across historical details', () => {
  window.history.replaceState({}, '', '/changelog');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Journal & Oura' }));
  expect(screen.getByRole('heading', { name: 'Personalized planning & conversational journal' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'PlanWise foundation' })).toBeNull();
  const search = screen.getByRole('searchbox', { name: 'Search updates' });
  fireEvent.change(search, { target: { value: 'Workout' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  fireEvent.change(search, { target: { value: 'not a known feature' } });
  expect(screen.getByRole('heading', { name: 'No matching updates' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show all updates' }));
  expect(screen.getAllByRole('article')).toHaveLength(data.entries.length);
  fireEvent.change(search, { target: { value: 'v1.1' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'First full application prototype' })).toBeTruthy();
});

test('homepage and signed-in header expose accessible changelog links', () => {
  const home = render(<MemoryRouter><HomePage /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'What’s new?' }).getAttribute('href')).toBe('/changelog');
  expect(within(screen.getByRole('navigation', {name:'Homepage navigation'})).getByRole('link', { name: 'Changelog' }).getAttribute('href')).toBe('/changelog');
  home.unmount();
  render(<MemoryRouter><SmartEventEntryHeader user={{ firstName:'Test' }} membership="basic" currentFeature="calendar" onFeatureChange={jest.fn()} logoutUser={jest.fn()} /></MemoryRouter>);
  const link = screen.getByRole('link', { name: 'Changelog' });
  expect(link.getAttribute('href')).toBe('/changelog');
  expect(link.getAttribute('target')).toBe('_blank');
});

test('clicking the public homepage footer version navigates to the matching Changelog release', () => {
  render(<MemoryRouter><Routes><Route path="/" element={<HomePage />} /><Route path="/changelog" element={<ChangelogPage />} /></Routes></MemoryRouter>);
  const link = within(screen.getByRole('contentinfo')).getByRole('link', { name: /Version .*View changelog/ });
  expect(link.textContent).toBe(data.entries[0].version);
  fireEvent.click(link);
  expect(screen.getByRole('heading', { level: 1, name: 'Changelog' })).toBeTruthy();
  expect(within(screen.getAllByRole('article')[0]).getByText(data.entries[0].version)).toBeTruthy();
});
