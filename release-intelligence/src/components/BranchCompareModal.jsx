import { useEffect, useState } from 'react';
import { api } from '../api';
import CompareSummary, { fileAnchor } from './CompareSummary';

function DiffBlock({ text }) {
  const lines = (text || '').split('\n');
  return (
    <pre className="diff">
      {lines.map((line, i) => {
        let cls = 'diff-ctx';
        if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index '))
          cls = 'diff-meta';
        else if (line.startsWith('@@')) cls = 'diff-hunk';
        else if (line.startsWith('+')) cls = 'diff-add';
        else if (line.startsWith('-')) cls = 'diff-del';
        return (
          <span key={i} className={`diff-line ${cls}`}>
            {line || ' '}
          </span>
        );
      })}
    </pre>
  );
}

function FileDiffSection({ fd }) {
  const [open, setOpen] = useState(fd.linesAdded + fd.linesRemoved <= 80);
  return (
    <div id={fileAnchor(fd.path)} className="file-diff">
      <button type="button" className="file-diff-head" onClick={() => setOpen((v) => !v)}>
        <span className="file-diff-toggle">{open ? '▾' : '▸'}</span>
        <code className="branch-name">{fd.path}</code>
        <span className="muted small">{fd.status}</span>
        <span className="diff-add small">+{fd.linesAdded}</span>
        <span className="diff-del small">−{fd.linesRemoved}</span>
        {fd.truncated && <span className="muted small">(truncated)</span>}
      </button>
      {open && (
        <>
          {fd.bullets && fd.bullets.length > 0 && (
            <ul className="bullet-list">
              {fd.bullets.map((b, i) => <li key={i} className="muted small">{b}</li>)}
            </ul>
          )}
          {fd.error && <p className="error-text">{fd.error}</p>}
          {fd.diff && <DiffBlock text={fd.diff} />}
        </>
      )}
    </div>
  );
}

function splitTableRow(row) {
  return row.split('|').slice(1, -1).map((c) => c.trim());
}

function SummaryView({ document }) {
  const lines = (document || '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) { i++; continue; }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'h3', text: trimmed.replace(/^###\s+/, '') });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'h2', text: trimmed.replace(/^##\s+/, '') });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h1', text: trimmed.replace(/^#\s+/, '') });
    } else if (trimmed.startsWith('```')) {
      let code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        code.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', text: code.join('\n') });
    } else if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        rows.push(lines[i].trim());
        i++;
      }
      i--;
      const headerRow = rows[0];
      const sepRow = rows[1];
      const dataRows = rows.slice(2);
      if (sepRow && sepRow.includes('---')) {
        blocks.push({ type: 'table', headers: splitTableRow(headerRow), rows: dataRows.map(splitTableRow) });
      }
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const items = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      i--;
      blocks.push({ type: 'ul', items });
    } else if (/^\d+\.\s/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      i--;
      blocks.push({ type: 'ol', items });
    } else if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
    } else {
      const paras = [trimmed];
      i++;
      while (i < lines.length && lines[i].trim() && !lines[i].trim().startsWith('#') && !lines[i].trim().startsWith('```') && !lines[i].trim().startsWith('|') && !lines[i].trim().startsWith('- ') && !lines[i].trim().startsWith('* ') && !/^\d+\.\s/.test(lines[i].trim()) && !/^-{3,}$/.test(lines[i].trim())) {
        paras.push(lines[i].trim());
        i++;
      }
      i--;
      blocks.push({ type: 'p', text: paras.join(' ') });
    }
    i++;
  }

  return (
    <div className="llm-summary-content">
      {blocks.map((b, idx) => {
        switch (b.type) {
          case 'h1': return <h1 key={idx}>{b.text}</h1>;
          case 'h2': return <h2 key={idx}>{b.text}</h2>;
          case 'h3': return <h3 key={idx}>{b.text}</h3>;
          case 'p': return <p key={idx}>{b.text}</p>;
          case 'hr': return <hr key={idx} />;
          case 'code': return <pre key={idx} className="llm-code"><code>{b.text}</code></pre>;
          case 'ul': return <ul key={idx}>{b.items.map((item, j) => <li key={j}>{item}</li>)}</ul>;
          case 'ol': return <ol key={idx}>{b.items.map((item, j) => <li key={j}>{item}</li>)}</ol>;
          case 'table':
            return (
              <table key={idx} className="llm-table">
                <thead>
                  <tr>{b.headers.map((h, j) => <th key={j}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {b.rows.map((row, j) => <tr key={j}>{row.map((c, k) => <td key={k}>{c}</td>)}</tr>)}
                </tbody>
              </table>
            );
          default: return null;
        }
      })}
    </div>
  );
}

export default function BranchCompareModal({ slug, branch, targetBranch, onClose }) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [linkCopied, setLinkCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [summaryState, setSummaryState] = useState({
    status: 'idle', // idle | generating | publishing | done | error
    document: null,
    page: null,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, error: null, data: null });
    setSummaryState({ status: 'idle', document: null, page: null, error: null });
    setShowDetails(false);
    api
      .branchDiff(slug, branch,targetBranch)
      .then((data) => !cancelled && setState({ loading: false, error: null, data }))
      .catch((err) => !cancelled && setState({ loading: false, error: err.message, data: null }));
    return () => {
      cancelled = true;
    };
  }, [slug, branch, targetBranch]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Auto-generate + auto-publish when data loads
  useEffect(() => {
    if (state.data && summaryState.status === 'idle') {
      generateAndPublish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data]);

  async function generateAndPublish() {
    if (!state.data) return;
    setSummaryState({ status: 'generating', document: null, page: null, error: null });
    try {
      const result = await api.generateSummary({ slug, data: state.data });
      const document = result.document;

      setSummaryState({ status: 'publishing', document, page: null, error: null });

      const slim = {
        ...state.data,
        fileDiffs: (state.data.fileDiffs || []).map((fd) => ({ ...fd, diff: undefined })),
      };
      const page = await api.publishToConfluence({ slug, data: slim, document });
      setSummaryState({ status: 'done', document, page, error: null });
    } catch (err) {
      setSummaryState((prev) => ({
        ...prev,
        status: 'error',
        error: err.message,
      }));
    }
  }

  async function copyConfluenceLink() {
    if (!summaryState.page?.url) return;
    await navigator.clipboard.writeText(summaryState.page.url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1500);
  }

  const d = state.data;
  const s = summaryState;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2>{s.status === 'done' ? 'Release Notes' : 'Branch comparison'}</h2>
            <p className="muted small">{slug} · {branch}</p>
          </div>
          <div className="modal-actions">
            <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
          </div>
        </header>

        <div className="modal-body">
          {state.loading && <p className="muted">Loading comparison…</p>}
          {state.error && <p className="error-text">{state.error}</p>}

          {/* Confluence link banner — shown when done */}
          {s.status === 'done' && s.page && (
            <div className="confluence-banner">
              <div className="confluence-banner-row">
                <span className="confluence-icon" aria-hidden="true">📄</span>
                <div className="confluence-banner-text">
                  <div className="confluence-banner-title">Published to Confluence</div>
                  <a
                    className="confluence-banner-link"
                    href={s.page.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {s.page.title || s.page.url}
                  </a>
                  <div className="confluence-banner-url">{s.page.url}</div>
                </div>
                <div className="confluence-banner-actions">
                  <button type="button" className="chip" onClick={copyConfluenceLink}>
                    {linkCopied ? 'Link copied ✓' : 'Copy link'}
                  </button>
                  <a className="chip" href={s.page.url} target="_blank" rel="noreferrer">
                    Open ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Generating */}
          {d && s.status === 'generating' && (
            <div className="llm-summary">
              <div className="llm-summary-header">
                <h3>Generating Release Notes…</h3>
                <span className="chip chip-static">Generating</span>
              </div>
              <p className="muted">Analysing commits, code diffs, and Jira tickets via LLM to produce professional release notes…</p>
              <div className="llm-summary-toolbar">
                <button type="button" className="chip" onClick={() => setShowDetails((v) => !v)}>
                  {showDetails ? 'Hide technical details' : 'View technical details'}
                </button>
              </div>
            </div>
          )}

          {/* Publishing to Confluence */}
          {d && s.status === 'publishing' && (
            <div className="llm-summary">
              <div className="llm-summary-header">
                <h3>Publishing to Confluence…</h3>
                <span className="chip chip-static">Publishing</span>
              </div>
              <p className="muted">Release notes generated. Now publishing to Confluence…</p>
              <div className="llm-summary-toolbar">
                <button type="button" className="chip" onClick={() => setShowDetails((v) => !v)}>
                  {showDetails ? 'Hide technical details' : 'View technical details'}
                </button>
              </div>
            </div>
          )}

          {/* Error */}
          {d && s.status === 'error' && (
            <div className="llm-summary">
              <div className="llm-summary-header">
                <h3>Release Notes</h3>
                <span className="chip chip-static chip-error">Error</span>
              </div>
              <p className="error-text">{s.error}</p>
              {s.document && (
                <div className="llm-summary-toolbar">
                  <button type="button" className="chip chip-accent" onClick={generateAndPublish}>Retry publishing</button>
                </div>
              )}
              {!s.document && (
                <div className="llm-summary-toolbar">
                  <button type="button" className="chip chip-accent" onClick={generateAndPublish}>Retry generation</button>
                </div>
              )}
            </div>
          )}

          {/* Done — show the release notes doc */}
          {d && s.status === 'done' && s.document && (
            <div className="llm-summary llm-summary-primary">
              <div className="llm-summary-header">
                <h3>Release Notes</h3>
                <span className="chip chip-static chip-success">Published ✓</span>
              </div>
              <SummaryView document={s.document} />
              <div className="llm-summary-toolbar">
                <button type="button" className="chip" onClick={() => setShowDetails((v) => !v)}>
                  {showDetails ? 'Hide technical details' : 'View technical details'}
                </button>
              </div>
            </div>
          )}

          {/* Fallback: should not normally be visible since auto-generation triggers */}
          {d && s.status === 'idle' && (
            <div className="llm-summary-toolbar" style={{ marginBottom: 16 }}>
              <button type="button" className="chip chip-accent" onClick={generateAndPublish}>
                Generate Release Notes
              </button>
            </div>
          )}

          {/* Technical details card (collapsible) */}
          {d && showDetails && (
            <div className="tech-details-card">
              <div className="tech-details-header">
                <h3 className="tech-details-title">Technical Details</h3>
                <div className="tech-details-actions">
                  <span className="chip chip-static chip-tech">{d.commits.length} commits · {d.fileDiffs.length} files</span>
                  <button type="button" className="chip" onClick={() => setShowDetails(false)} title="Hide technical details">✕</button>
                </div>
              </div>

              <div className="compare-range">
                <code className="branch-name">{d.selected.name}</code>
                <span className="muted">←</span>
                <code className="branch-name">{d.previous.name}</code>
                <span className="muted small">
                  {(d.selected.hash || '').slice(0, 8)} … {(d.previous.hash || '').slice(0, 8)}
                </span>
              </div>

              <CompareSummary data={d} />

              <section className="tech-details-subsection">
                <h4 className="tech-subsection-h">Commits ({d.commits.length})</h4>
                <ul className="tech-commit-list">
                  {d.commits.map((c) => (
                    <li key={c.hash} className="tech-commit-row">
                      <code className="hash">{c.shortHash}</code>
                      <div className="tech-commit-info">
                        <span className="tech-commit-subject">{c.subject}</span>
                        <span className="muted small">
                          {c.author ? c.author : ''}
                          {c.jiraKeys.length ? ` · ${c.jiraKeys.join(', ')}` : ''}
                        </span>
                      </div>
                    </li>
                  ))}
                  {d.commits.length === 0 && <li className="muted">No commits between these branches.</li>}
                </ul>
              </section>

              <section className="tech-details-subsection">
                <h4 className="tech-subsection-h">Per-file diffs ({d.fileDiffs.length})</h4>
                {d.fileDiffs.map((fd) => <FileDiffSection key={fd.path} fd={fd} />)}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
