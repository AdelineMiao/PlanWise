import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LegalLinks } from '../Legal/LegalPage';
import data from './changelogData.json';
import './ChangelogPage.css';

const CATEGORIES = ['All updates', 'Calendar', 'AI & planning', 'Journal & Oura', 'Accounts & billing', 'Platform'];
const formatDate = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const formatMonth = month => new Date(month + '-01T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const matchesSearch = (entry, term) => [entry.title, entry.summary, entry.category, ...(entry.relatedCategories || []), entry.date, entry.firstDate, ...entry.changes.flat()].join(' ').toLowerCase().includes(term);

function ChangeCard({ entry, latest }) {
  return <article className="change-card" id={entry.id} aria-labelledby={'change-title-' + entry.id}>
    <div className="change-date">
      {entry.firstDate !== entry.date && <span>{formatDate(entry.firstDate)} –</span>}
      <time dateTime={entry.date}>{formatDate(entry.date)}</time>
    </div>
    <div className={'change-details' + (latest ? ' change-latest' : '')}>
      <div className="change-labels">
        <span className="change-category">{entry.category}</span>
        {latest && <span className="change-new">Latest product update</span>}
        {entry.scope === 'internal' && <span className="change-internal">Internal · separate branch</span>}
      </div>
      <h3 id={'change-title-' + entry.id}>{entry.title}</h3>
      <p className="change-summary">{entry.summary}</p>
      <ul className="change-list">
        {entry.changes.map(([kind, description], index) => <li key={index}>
          <span className={'change-kind change-kind-' + kind.toLowerCase()}>{kind}</span>
          <span>{description}</span>
        </li>)}
      </ul>
    </div>
  </article>;
}

export default function ChangelogPage() {
  const [filter, setFilter] = useState('All updates');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const former = document.title;
    document.title = 'Changelog | PlanWise';
    return () => { document.title = former; };
  }, []);
  const filtered = useMemo(() => data.entries.filter(entry =>
    (filter === 'All updates' || entry.category === filter || (entry.relatedCategories || []).includes(filter)) &&
    matchesSearch(entry, search.trim().toLowerCase())
  ), [filter, search]);
  const groups = useMemo(() => {
    const byMonth = new Map();
    filtered.forEach(entry => {
      const month = entry.date.slice(0, 7);
      if (!byMonth.has(month)) byMonth.set(month, []);
      byMonth.get(month).push(entry);
    });
    return Array.from(byMonth.entries());
  }, [filtered]);
  const reset = () => { setFilter('All updates'); setSearch(''); };
  return <div className="change-page">
    <header className="change-top">
      <div className="change-top-inner">
        <Link to="/" className="change-brand"><span aria-hidden="true">P</span>PlanWise</Link>
        <nav aria-label="Public navigation"><Link to="/changelog" aria-current="page">Changelog</Link><Link to="/privacy">Privacy</Link><Link to="/" className="change-open">Open PlanWise <span aria-hidden="true">↗</span></Link></nav>
      </div>
    </header>
    <main className="change-shell">
      <header className="change-hero">
        <h1>Changelog</h1>
        <p>See what’s new in PlanWise, from the calendar and AI assistant to your journal and daily planning experience.</p>
        <div className="change-period">
          <span><b>{data.entries.length}</b> product and development milestones</span>
          <span>Since Apr 2025</span>
        </div>
      </header>
      <section className="change-controls" aria-label="Filter updates">
        <label className="change-search">Search updates
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search for a feature…" />
        </label>
        <div className="change-filters" aria-label="Filter by category">
          {CATEGORIES.map(category => <button type="button" aria-pressed={filter === category} key={category} onClick={() => setFilter(category)}>{category}</button>)}
        </div>
      </section>
      <div className="change-layout">
        <aside className="change-aside" aria-label="Update history">
          <div className="change-aside-inner">
            <h2>History</h2>
            <nav aria-label="Jump to month">
              {groups.map(([month]) => <a key={month} href={'#month-' + month}>{formatMonth(month)}</a>)}
            </nav>
            <p>Milestones reflect Git history in UTC+8, rather than confirmed production release dates. Internal testing work is marked separately.</p>
          </div>
        </aside>
        <section className="change-feed" aria-label="Changelog timeline">
          <div className="change-result"><span role="status">{filtered.length} of {data.entries.length} updates</span>{(search || filter !== 'All updates') && <button onClick={reset} type="button">Clear filters</button>}</div>
          {groups.length ? groups.map(([month, entries]) => <section className="change-month" key={month} id={'month-' + month}>
            <h2>{formatMonth(month)}</h2>
            {entries.map(entry => <ChangeCard entry={entry} key={entry.id} latest={entry.id === data.entries[0].id} />)}
          </section>) : <div className="change-empty"><h2>No matching updates</h2><p>Try a different search or choose another category.</p><button type="button" onClick={reset}>Show all updates</button></div>}
        </section>
      </div>
    </main>
    <footer className="pw-legal-footer"><span>© {new Date().getFullYear()} PlanWise</span><LegalLinks/></footer>
  </div>;
}
