import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SmartEventEntry from './SmartEventEntry';
import changelog from '../Changelog/changelogData.json';
import { loadWorkspace, loadHabits } from '../../Services/supabase';

jest.mock('./CalendarWorkspace', () => () => <div>Calendar workspace</div>);
jest.mock('./DailyJournal', () => () => <div>Journal workspace</div>);
jest.mock('./TodayPlan', () => () => <div>Today workspace</div>);
jest.mock('../../Services/openAIservice', () => ({ __esModule: true, default: {} }));
jest.mock('../../Services/supabase', () => ({
  loadWorkspace: jest.fn(),
  loadHabits: jest.fn(),
}));

test('the workspace footer links the current release to Changelog in every section', async () => {
  loadWorkspace.mockResolvedValue({ events: [], journalEntries: [], categories: [] });
  loadHabits.mockResolvedValue({habits:[],checkins:[]});
  render(<MemoryRouter><SmartEventEntry user={{ id: 'test', firstName: 'Adeline' }} membership="lifetime" logoutUser={jest.fn()} /></MemoryRouter>);
  await screen.findByText('Calendar workspace');
  const assertVersionLink = () => {
    const footer = screen.getByRole('contentinfo', { name: 'PlanWise version' });
    const link = within(footer).getByRole('link', { name: /View changelog/ });
    expect(link.textContent).toContain(changelog.entries[0].version);
    expect(link.getAttribute('href')).toBe('/changelog');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  };
  assertVersionLink();
  fireEvent.click(screen.getByRole('button', { name: 'Daily Journal' }));
  expect(screen.getByText('Journal workspace')).toBeTruthy();
  assertVersionLink();
  fireEvent.click(screen.getByRole('button', { name: 'Today Plan' }));
  expect(screen.getByText('Today workspace')).toBeTruthy();
  assertVersionLink();
});
