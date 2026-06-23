import { useEffect, useState } from 'react';
import { api } from '../api';

export default function JiraPanel() {
  const [projects, setProjects] = useState({ loading: true, error: null, list: [] });
  const [projectKey, setProjectKey] = useState('');
  const [issues, setIssues] = useState({ loading: false, error: null, list: [] });

  useEffect(() => {
    let cancelled = false;
    api
      .jiraProjects()
      .then((data) => !cancelled && setProjects({ loading: false, error: null, list: data.projects || [] }))
      .catch((err) => !cancelled && setProjects({ loading: false, error: err.message, list: [] }));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!projectKey) {
      setIssues({ loading: false, error: null, list: [] });
      return;
    }
    let cancelled = false;
    setIssues({ loading: true, error: null, list: [] });
    api
      .jiraIssues(projectKey)
      .then((data) => !cancelled && setIssues({ loading: false, error: null, list: data.issues || [] }))
      .catch((err) => !cancelled && setIssues({ loading: false, error: err.message, list: [] }));
    return () => {
      cancelled = true;
    };
  }, [projectKey]);

  const noProjects = !projects.loading && !projects.error && projects.list.length === 0;

  return (
    <section className="panel jira-panel">
      <header className="panel-header">
        <h2>Jira</h2>
        <span className="count">{projects.list.length} projects</span>
      </header>

      {projects.loading && <p className="muted">Loading projects…</p>}
      {projects.error && <p className="error-text">{projects.error}</p>}
      {noProjects && (
        <p className="muted">
          No Jira projects visible. The configured token likely doesn't have Jira read scopes
          (or the account has no Jira product access in this site).
        </p>
      )}

      {projects.list.length > 0 && (
        <div className="jira-controls">
          <label htmlFor="jira-project">Project</label>
          <select
            id="jira-project"
            value={projectKey}
            onChange={(e) => setProjectKey(e.target.value)}
          >
            <option value="">— select a project —</option>
            {projects.list.map((p) => (
              <option key={p.key} value={p.key}>
                {p.key} · {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {issues.loading && <p className="muted">Loading issues…</p>}
      {issues.error && <p className="error-text">{issues.error}</p>}
      <ul className="list">
        {issues.list.map((i) => (
          <li key={i.key} className="list-row">
            <div className="list-row-main">
              <div>
                <code className="issue-key">{i.key}</code> {i.summary}
              </div>
              <div className="muted small">
                {i.issueType} · {i.status}
                {i.priority && <> · {i.priority}</>}
                {i.assignee && <> · {i.assignee}</>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
