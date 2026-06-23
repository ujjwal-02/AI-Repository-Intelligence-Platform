// Documentation-style summary of a branch comparison.
// Three panels:
//   Overview  — headline numbers + version bumps
//   Developer — per-ticket cards listing files to touch (jump links into the diff)
//   QA        — per-commit verification steps QA can run from the application UI

function fileAnchor(path) {
  return `file-${path.replace(/[^a-zA-Z0-9]/g, '-')}`;
}

function scrollToFile(path) {
  const el = document.getElementById(fileAnchor(path));
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function CompareSummary({ data }) {
  const { summary, jiraTickets, jiraKeys, ticketsToFiles, commits, qaPlan, jiraProbe } = data;
  const t = summary.totals;
  const ticketsByKey = Object.fromEntries((jiraTickets || []).map((tk) => [tk.key, tk]));
  const commitsByKey = {};
  for (const c of commits) {
    for (const k of c.jiraKeys) {
      commitsByKey[k] = commitsByKey[k] || [];
      commitsByKey[k].push(c);
    }
  }
  const orphanCommits = commits.filter((c) => c.jiraKeys.length === 0);

  return (
    <>
      <section className="doc-panel">
        <h3 className="doc-h">Overview</h3>
        <div className="stat-row">
          <div className="stat"><b>{t.commits}</b><span>commits</span></div>
          <div className="stat"><b>{t.files}</b><span>files</span></div>
          <div className="stat stat-add"><b>+{t.linesAdded}</b><span>added</span></div>
          <div className="stat stat-del"><b>−{t.linesRemoved}</b><span>removed</span></div>
          <div className="stat"><b>{t.tickets}</b><span>Jira tickets</span></div>
        </div>
        {summary.versionBumps.length > 0 && (
          <>
            <h4 className="doc-sub">Version / config bumps</h4>
            <ul className="kv-list">
              {summary.versionBumps.map((v, i) => (
                <li key={i}>
                  <code className="kv-key">{v.key}</code>
                  <span className="kv-from">{v.from}</span>
                  <span className="muted">→</span>
                  <span className="kv-to">{v.to}</span>
                  <span className="muted small">in {v.path}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="doc-panel">
        <h3 className="doc-h">Developer view — where to go to fix or extend</h3>
        {jiraProbe && !jiraProbe.ok && (
          <p className="muted small">
            Jira lookup unavailable ({jiraProbe.message || 'no auth'}) — ticket titles/status not shown. Keys remain clickable.
          </p>
        )}
        {jiraKeys.length === 0 && (
          <p className="muted small">No valid Jira keys found in commit messages for this range.</p>
        )}
        {jiraKeys.map((key) => {
          const tk = ticketsByKey[key] || { key };
          const files = ticketsToFiles[key] || [];
          const cs = commitsByKey[key] || [];
          return (
            <div key={key} className="ticket-card">
              <div className="ticket-head">
                <a className="issue-key" href={tk.url || '#'} target="_blank" rel="noreferrer">{key}</a>
                <span className="ticket-summary">
                  {tk.summary
                    ? tk.summary
                    : tk.validity === 'unknown'
                      ? <em className="muted">open in Jira for details</em>
                      : <em className="muted">{tk.error || 'Loading…'}</em>}
                </span>
                {tk.status && <span className="chip chip-static">{tk.status}</span>}
                {tk.issueType && <span className="chip chip-static">{tk.issueType}</span>}
                {tk.priority && <span className="chip chip-static">P: {tk.priority}</span>}
                {tk.assignee && <span className="muted small">@ {tk.assignee}</span>}
              </div>
              <div className="ticket-body">
                <div className="ticket-col">
                  <div className="muted small">Touched files ({files.length})</div>
                  <ul className="link-list">
                    {files.map((p) => (
                      <li key={p}>
                        <button type="button" className="linkish" onClick={() => scrollToFile(p)} title="Jump to diff">{p}</button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="ticket-col">
                  <div className="muted small">Commits ({cs.length})</div>
                  <ul className="link-list">
                    {cs.map((c) => (
                      <li key={c.hash}><code className="hash">{c.shortHash}</code> {c.subject}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          );
        })}
        {orphanCommits.length > 0 && (
          <div className="ticket-card">
            <div className="ticket-head"><span className="ticket-summary"><em>Commits without a Jira key</em></span></div>
            <ul className="link-list">
              {orphanCommits.map((c) => (
                <li key={c.hash}><code className="hash">{c.shortHash}</code> {c.subject} <span className="muted small">— {c.author}</span></li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="doc-panel">
        <h3 className="doc-h">QA view — what to test on screen</h3>
        {qaPlan && qaPlan.headline && qaPlan.headline.length > 0 && (
          <ul className="qa-list">
            {qaPlan.headline.map((h, i) => <li key={i}>{h}</li>)}
          </ul>
        )}

        {qaPlan && qaPlan.byCommit && qaPlan.byCommit.length > 0 && (
          <>
            <h4 className="doc-sub">Per-commit verification</h4>
            {qaPlan.byCommit.map((entry) => (
              <div key={entry.shortHash} className="qa-block">
                <div className="qa-commit-head">
                  <code className="hash">{entry.shortHash}</code>
                  <span>{entry.subject}</span>
                  {entry.jiraKeys && entry.jiraKeys.map((k) => (
                    <a
                      key={k}
                      className="chip chip-static"
                      href={(ticketsByKey[k] && ticketsByKey[k].url) || '#'}
                      target="_blank"
                      rel="noreferrer"
                    >{k}</a>
                  ))}
                </div>
                {entry.features && entry.features.length > 0 && (
                  <div className="muted small">Areas touched: {entry.features.join(', ')}</div>
                )}
                <ul className="qa-list">
                  {entry.verifyOnScreen.map((v, i) => (
                    <li key={i}><label><input type="checkbox" /> {v}</label></li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}

        {qaPlan && qaPlan.smokeChecks && qaPlan.smokeChecks.length > 0 && (
          <>
            <h4 className="doc-sub">Smoke checks</h4>
            <ul className="qa-list">
              {qaPlan.smokeChecks.map((s, i) => (
                <li key={i}><label><input type="checkbox" /> {s}</label></li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

export { fileAnchor };
