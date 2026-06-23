import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import BranchCompareModal from './BranchCompareModal';


const NO_PREFIX = '(no prefix)';
const ALL = '__all__';
const OTHER = '__other__';
const KNOWN_PREFIXES = ['cb', 'release'];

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

function prefixOf(name) {
  const slash = name.indexOf('/');
  return slash === -1 ? NO_PREFIX : name.slice(0, slash);
}

function parseVersion(name) {
  const slash = name.indexOf('/');
  if (slash === -1) return null;
  const raw = name.slice(slash + 1);
  const m = raw.match(/(\d+\.\d+(?:\.\d+)*)/);
  if (!m) return null;
  return m[1].split('.').map(Number);
}

function isLowerVersion(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  if (!va || !vb) return false;
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const na = va[i] || 0;
    const nb = vb[i] || 0;
    if (na !== nb) return na < nb;
  }
  return false;
}

export default function BranchesPanel({ slug }) {
  const [state, setState] = useState({ loading: false, error: null, branches: [] });
  const [filter, setFilter] = useState(ALL);
  const [compareBranch, setCompareBranch] = useState(null);
  const [compareTarget, setCompareTarget] = useState(null);
  const [pickingTarget, setPickingTarget] = useState(null);

  useEffect(() => {
    if (!slug) {
      setState({ loading: false, error: null, branches: [] });
      return;
    }
    let cancelled = false;
    setState({ loading: true, error: null, branches: [] });
    setFilter(ALL);
    api
      .branches(slug)
      .then((data) => !cancelled && setState({ loading: false, error: null, branches: data.branches || [] }))
      .catch((err) => !cancelled && setState({ loading: false, error: err.message, branches: [] }));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  function groupPrefix(p) {
    if (KNOWN_PREFIXES.includes(p) || p === NO_PREFIX) return p;
    return OTHER;
  }

  const filterChips = useMemo(() => {
    const counts = new Map();
    for (const b of state.branches) {
      const g = groupPrefix(prefixOf(b.name));
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => {
      if (a[0] === OTHER) return 1;
      if (b[0] === OTHER) return -1;
      return b[1] - a[1];
    });
  }, [state.branches]);

  const visible = useMemo(() => {
    if (filter === ALL) return state.branches;
    if (filter === OTHER) return state.branches.filter((b) => !KNOWN_PREFIXES.includes(prefixOf(b.name)));
    return state.branches.filter((b) => prefixOf(b.name) === filter);
  }, [state.branches, filter]);

  function handleCompareClick(branchName) {
    setPickingTarget(branchName);
    setCompareTarget(null);
  }

  function handleTargetSelect(targetName) {
    if (targetName) {
      setCompareTarget(targetName);
      setCompareBranch(pickingTarget);
      setPickingTarget(null);
    } else {
      setPickingTarget(null);
    }
  }

  function eligibleTargets(branchName) {
    const p = prefixOf(branchName);
    return state.branches.filter((b) => {
      if (b.name === branchName) return false;
      if (prefixOf(b.name) !== p) return false;
      return isLowerVersion(b.name, branchName);
    });
  }

  return (
    <section className="panel jira-panel">
      <header className="panel-header">
        <h2>Branches</h2>
        {!state.loading && !state.error && (
          <span className="count">
            {filter === ALL ? state.branches.length : `${visible.length} / ${state.branches.length}`}
          </span>
        )}
      </header>

      {!slug && <p className="muted">Select a repository to see branches.</p>}
      {state.loading && <p className="muted">Loading…</p>}
      {state.error && <p className="error-text">{state.error}</p>}

      {!state.loading && !state.error && state.branches.length > 0 && filterChips.length > 0 && (
        <div className="chip-row">
          <button
            type="button"
            className={`chip${filter === ALL ? ' active' : ''}`}
            onClick={() => setFilter(ALL)}
          >
            All <span className="chip-count">{state.branches.length}</span>
          </button>
          {filterChips.map(([p, n]) => (
            <button
              key={p}
              type="button"
              className={`chip${filter === p ? ' active' : ''}`}
              onClick={() => setFilter(p)}
              title={p === NO_PREFIX ? 'Branches without a /' : p === OTHER ? 'Other prefixes' : `${p}/*`}
            >
              {p === NO_PREFIX ? '(no prefix)' : p === OTHER ? 'Other' : p} <span className="chip-count">{n}</span>
            </button>
          ))}
        </div>
      )}

      {!state.loading && !state.error && slug && state.branches.length === 0 && (
        <p className="muted">No branches found.</p>
      )}
      <ul className="list">
        {visible.map((b) => {
          const hasPrefix = b.name.includes('/');
          const isPicking = pickingTarget === b.name;
          const targets = isPicking ? eligibleTargets(b.name) : [];
          return (
            <li key={b.name} className="list-row">
              <div className="list-row-main">
                <code className="branch-name">{b.name}</code>
              </div>
              <div className="list-row-meta">
                {hasPrefix && !isPicking && (
                  <button
                    type="button"
                    className="chip"
                    onClick={() => handleCompareClick(b.name)}
                    title="Compare with a previous branch"
                  >
                    Compare ↔
                  </button>
                )}
                {isPicking && (
                  <select
                    className="compare-target-select"
                    value=""
                    onChange={(e) => handleTargetSelect(e.target.value)}
                    onBlur={() => setPickingTarget(null)}
                    autoFocus
                  >
                    <option value="">Choose target…</option>
                    {targets.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                    {targets.length === 0 && (
                      <option value="" disabled>No older branches</option>
                    )}
                  </select>
                )}
                {b.hash && <code className="hash">{b.hash}</code>}
                <span className="muted">{timeAgo(b.date)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {compareBranch && compareTarget && (
        <BranchCompareModal
          slug={slug}
          branch={compareBranch}
          targetBranch={compareTarget}
          onClose={() => { setCompareBranch(null); setCompareTarget(null); }}
        />
      )}
    </section>
  );
}