import { useEffect, useState } from 'react';
import { api } from '../api';

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function PullRequestsPanel({ slug }) {
  const [state, setState] = useState({ loading: false, error: null, prs: [] });

  useEffect(() => {
    if (!slug) {
      setState({ loading: false, error: null, prs: [] });
      return;
    }
    let cancelled = false;
    setState({ loading: true, error: null, prs: [] });
    api
      .pullRequests(slug)
      .then((data) => !cancelled && setState({ loading: false, error: null, prs: data.pullRequests || [] }))
      .catch((err) => !cancelled && setState({ loading: false, error: err.message, prs: [] }));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <section className="panel">
      <header className="panel-header">
        <h2>Open Pull Requests</h2>
        {!state.loading && !state.error && <span className="count">{state.prs.length}</span>}
      </header>
      {!slug && <p className="muted">Select a repository to see pull requests.</p>}
      {state.loading && <p className="muted">Loading…</p>}
      {state.error && <p className="error-text">{state.error}</p>}
      {!state.loading && !state.error && slug && state.prs.length === 0 && (
        <p className="muted">No open pull requests.</p>
      )}
      <ul className="list">
        {state.prs.map((pr) => (
          <li key={pr.id} className="list-row">
            <div className="list-row-main">
              <a className="pr-title" href={pr.url} target="_blank" rel="noreferrer">
                #{pr.id} {pr.title}
              </a>
              <div className="muted small">
                <code>{pr.source}</code> → <code>{pr.destination}</code>
                {pr.author && <> · by {pr.author}</>}
              </div>
            </div>
            <div className="list-row-meta">
              <span className="muted">{timeAgo(pr.updatedOn)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
