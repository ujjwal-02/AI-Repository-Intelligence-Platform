import { useEffect, useMemo, useRef, useState } from 'react';

export default function RepoSelector({ repos, value, onChange, loading, error }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const selected = useMemo(
    () => repos.find((r) => r.slug === value) || null,
    [repos, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.mainBranch && r.mainBranch.toLowerCase().includes(q))
    );
  }, [repos, query]);

  useEffect(() => {
    if (activeIndex >= filtered.length) setActiveIndex(0);
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    function onDocClick(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${activeIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  function pick(repo) {
    onChange(repo ? repo.slug : null);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && filtered[activeIndex]) pick(filtered[activeIndex]);
      else setOpen(true);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  }

  const disabled = loading || !!error;
  const displayValue = open ? query : selected ? `${selected.name}${selected.mainBranch ? ` (${selected.mainBranch})` : ''}` : '';
  const placeholder = loading
    ? 'Loading repositories…'
    : error
    ? 'Failed to load'
    : `Search ${repos.length} repositories…`;

  return (
    <div className="repo-selector" ref={rootRef}>
      <label htmlFor="repo-search">Repository</label>
      <div className={`combobox ${open ? 'open' : ''} ${disabled ? 'disabled' : ''}`}>
        <input
          id="repo-search"
          ref={inputRef}
          type="text"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={placeholder}
          value={displayValue}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
        />
        {selected && !open && (
          <button
            type="button"
            className="combobox-clear"
            aria-label="Clear selection"
            onMouseDown={(e) => {
              e.preventDefault();
              pick(null);
            }}
          >
            ×
          </button>
        )}
        {open && (
          <ul className="combobox-list" ref={listRef} role="listbox">
            {filtered.length === 0 && (
              <li className="combobox-empty">No repositories match “{query}”</li>
            )}
            {filtered.map((r, i) => (
              <li
                key={r.slug}
                data-idx={i}
                role="option"
                aria-selected={r.slug === value}
                className={`combobox-option${i === activeIndex ? ' active' : ''}${r.slug === value ? ' selected' : ''}`}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(r);
                }}
              >
                <span className="combobox-option-name">{r.name}</span>
                {r.mainBranch && <code className="combobox-option-branch">{r.mainBranch}</code>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
