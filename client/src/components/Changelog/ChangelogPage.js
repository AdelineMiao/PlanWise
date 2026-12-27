import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LegalLinks } from '../Legal/LegalPage';
import data from './changelogData.json';
import './ChangelogPage.css';

const CATEGORIES = ['All updates', 'Calendar', 'AI & planning', 'Journal & Oura', 'Accounts & billing', 'Platform'];
const matchesSearch = (entry, term) => [entry.version, entry.title, entry.summary, ...entry.categories, ...entry.changes.flat()].join(' ').toLowerCase().includes(term);

function ChangeCard({ entry, latest }) {
  return <article className="change-card" id={entry.id} aria-labelledby={'change-title-' + entry.id}>
    <div className={'change-version' + (latest ? ' change-version-latest' : '')}>
      <span>{entry.version}</span>
      {latest && <small>Latest</small>}
    </div>
    <div className={'change-details' + (latest ? ' change-latest' : '')}>
      <h2 id={'change-title-' + entry.id}>{entry.title}</h2>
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
    (filter === 'All updates' || entry.categories.includes(filter)) &&
    matchesSearch(entry, search.trim().toLowerCase())
  ), [filter, search]);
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
        <p>Explore every stage of PlanWise, from our first scheduling prototype to personalized planning.</p>
      </header>
      <section className="change-controls" aria-label="Filter updates">
        <label className="change-search">Search updates
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search a version or feature…" />
        </label>
        <div className="change-filters" aria-label="Filter by category">
          {CATEGORIES.map(category => <button type="button" aria-pressed={filter === category} key={category} onClick={() => setFilter(category)}>{category}</button>)}
        </div>
      </section>
      <div className="change-layout">
        <aside className="change-aside" aria-label="Version history">
          <div className="change-aside-inner">
            <h2>Versions</h2>
            <nav aria-label="Jump to version">
              {filtered.map(entry => <a key={entry.id} href={'#' + entry.id}>{entry.version}</a>)}
            </nav>
            <p>Version labels group historical development milestones and are not original GitHub release tags.</p>
          </div>
        </aside>
        <section className="change-feed" aria-label="Changelog versions">
          <div className="change-result"><span role="status">{filtered.length} of {data.entries.length} versions</span>{(search || filter !== 'All updates') && <button onClick={reset} type="button">Clear filters</button>}</div>
          {filtered.length ? filtered.map(entry => <ChangeCard entry={entry} key={entry.id} latest={entry.id === data.entries[0].id} />)
           : <div className="change-empty"><h2>No matching updates</h2><p>Try a different search or choose another category.</p><button type="button" onClick={reset}>Show all updates</button></div>}
        </section>
      </div>
    </main>
    <footer className="pw-legal-footer"><span>© {new Date().getFullYear()} PlanWise</span><LegalLinks/></footer>
  </div>;
}
