import React from 'react';
import { Link } from 'react-router-dom';
import data from './changelogData.json';
import './VersionLink.css';

export default function VersionLink({ newTab = false }) {
  const version = data.entries[0].version;
  return (
    <Link
      className="pw-version-link"
      to="/changelog"
      target={newTab ? '_blank' : undefined}
      rel={newTab ? 'noopener noreferrer' : undefined}
      aria-label={`Version ${version} — View changelog${newTab ? ' (opens in a new tab)' : ''}`}
      title="View changelog"
    >
      <span>{version}</span>
      {newTab && <span className="pw-version-arrow" aria-hidden="true">↗</span>}
    </Link>
  );
}
