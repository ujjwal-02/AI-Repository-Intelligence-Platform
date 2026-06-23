// Pure helpers for classifying files and synthesizing change-summary data.
// No network calls here — fed by the branch-diff endpoint.

// Bucket a file path into a coarse category that drives the documentation view.
// Order matters: test/docs before source so framework files don't get mis-bucketed.
export function categorizeFile(path) {
  if (!path) return 'other';
  const p = path.toLowerCase();
  if (/(^|\/)(tests?|__tests__|spec)\//.test(p) || /\.(spec|test)\.[a-z0-9]+$/.test(p)) return 'test';
  if (p.endsWith('.md') || p.startsWith('docs/') || /(^|\/)readme/.test(p) || /(^|\/)changelog/.test(p)) return 'docs';
  if (/^(ci|cd)\//.test(p) || /(^|\/)(helm|k8s|kubernetes|terraform|deploy|deployment)\//.test(p) || /(^|\/)dockerfile$/.test(p) || p.endsWith('.tf')) return 'infra';
  if (p.endsWith('.gradle') || p.endsWith('.gradle.kts') || p.endsWith('pom.xml') || p.endsWith('build.sbt') || p.endsWith('package.json') || p.endsWith('makefile') || p.endsWith('go.mod')) return 'build';
  if (p.endsWith('.properties') || p.endsWith('.yaml') || p.endsWith('.yml') || p.endsWith('.toml') || p.endsWith('.ini') || /(^|\/)config\//.test(p) || /(^|\/)\.env/.test(p)) return 'config';
  if (/\.(java|kt|scala|py|js|jsx|ts|tsx|go|rb|cs|cpp|c|h|php|swift|rs|sql)$/.test(p)) return 'source';
  return 'other';
}

// Detect `_FOO='V1'` -> `_FOO='V2'` and `key: V1` -> `key: V2` style version bumps in a unified diff.
// Returns [{ key, from, to }] in encounter order, deduped by key.
// Filters down to entries that are *actually* version-shaped to avoid pulling in
// every key/value change (URLs, task names, etc.) as a "bump".
const VERSION_KEY_RE = /(version|tag|release|build[_-]?(number|tag)?|cb[_-]?version)/i;
const VERSION_VAL_RE = /\d+\.\d+/;
export function extractVersionBumps(diff) {
  if (!diff) return [];
  const minus = new Map();
  const out = [];
  const seen = new Set();
  const parse = (line) => {
    const m = line.match(/^[+-]\s*([A-Za-z0-9_.\-]+)\s*[:=]\s*['"]?([^'"\n#]+?)['"]?\s*$/);
    return m ? { key: m[1], val: m[2].trim() } : null;
  };
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('---') || raw.startsWith('+++') || raw.startsWith('@@') || raw.startsWith('diff ') || raw.startsWith('index ')) {
      continue;
    }
    if (raw.startsWith('-')) {
      const p = parse(raw);
      if (p) minus.set(p.key, p.val);
    } else if (raw.startsWith('+')) {
      const p = parse(raw);
      if (!p || !minus.has(p.key) || minus.get(p.key) === p.val || seen.has(p.key)) continue;
      const from = minus.get(p.key);
      const looksVersionish =
        VERSION_KEY_RE.test(p.key) ||
        (VERSION_VAL_RE.test(from) && VERSION_VAL_RE.test(p.val));
      if (!looksVersionish) continue;
      out.push({ key: p.key, from, to: p.val });
      seen.add(p.key);
    }
  }
  return out;
}

// Stricter than the loose regex used to spot any candidate key in a commit message.
// Requires a 2-10 letter project key (no digits/underscores) and a non-zero numeric id.
// Used to drop noise like "FU-00", "_RULES-0", or random ALL_CAPS-NN patterns.
const STRICT_KEY_RE = /\b[A-Z]{2,10}-\d{1,6}\b/g;

export function strictJiraKeys(text) {
  if (!text) return [];
  const out = new Set();
  for (const m of text.matchAll(STRICT_KEY_RE)) {
    const key = m[0];
    const num = parseInt(key.split('-')[1], 10);
    if (num > 0) out.add(key);
  }
  return [...out];
}

// Try to turn a repo path into a user-visible feature name a QA can reason about.
// Heuristics walk the path looking for conventional containers (pages/components/etc.)
// and pick the first meaningful directory or filename after that marker.
const FEATURE_PARENTS = new Set([
  'pages', 'page', 'screens', 'screen', 'views', 'view', 'routes', 'route',
  'features', 'feature', 'remotes', 'modules', 'containers', 'components', 'component',
]);
const PRETTY = (s) => s
  .replace(/\.[a-z0-9]+$/i, '')
  .replace(/^index$/i, '')
  .replace(/[._-]+/g, ' ')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .trim();

export function deriveFeatureName(path) {
  if (!path) return null;
  const base = path.split('/').pop();
  if (/^package(-lock)?\.json$/i.test(base) || base === '.npmrc' || /^yarn\.lock$/i.test(base) || /^pnpm-lock\.yaml$/i.test(base)) {
    return 'Project dependencies';
  }
  if (/dockerfile/i.test(base) || /^Chart\.ya?ml$/i.test(base) || /\.(gradle|gradle\.kts)$/i.test(base) || /^pom\.xml$/i.test(base)) {
    return 'Build / deployment';
  }
  if (/\.properties$/i.test(base) || /\.ya?ml$/i.test(base) || /(^|\/)\.env/i.test(path)) {
    return 'Deployment config';
  }
  const parts = path.split('/');
  for (let i = 0; i < parts.length - 1; i++) {
    if (FEATURE_PARENTS.has(parts[i].toLowerCase())) {
      const next = parts[i + 1];
      const pretty = PRETTY(next) || PRETTY(parts[i + 2] || '');
      if (pretty) return pretty;
    }
  }
  const stem = PRETTY(base);
  return stem || null;
}

// Build a QA plan keyed by commit: each entry describes user-visible features
// suspected to have changed and natural-language verification steps QA can run
// from the application UI (no file paths).
export function buildQAPlan({ commits, fileDiffs, versionBumps }) {
  const diffByPath = Object.fromEntries((fileDiffs || []).map((fd) => [fd.path, fd]));
  const allCategories = new Set();
  const allFeatures = new Set();
  const byCommit = commits.map((c) => {
    const featSet = new Set();
    const catSet = new Set();
    for (const p of c.files || []) {
      const fd = diffByPath[p];
      if (fd) catSet.add(fd.category);
      const name = deriveFeatureName(p);
      if (name) featSet.add(name);
    }
    for (const cat of catSet) allCategories.add(cat);
    for (const f of featSet) allFeatures.add(f);
    const verify = [];
    if (catSet.has('source')) {
      const visible = [...featSet].filter((f) => f !== 'Project dependencies' && f !== 'Build / deployment' && f !== 'Deployment config');
      for (const f of visible.slice(0, 3)) {
        verify.push(`Open the "${f}" area in the app and confirm it renders without console errors; exercise the primary actions (click / input / save) and verify behaviour matches the previous build.`);
      }
      if (visible.length === 0) {
        verify.push('Exercise the main user flows and confirm no console errors or visual regressions appear.');
      }
    }
    if (catSet.has('build') || featSet.has('Project dependencies')) {
      verify.push('Run a fresh build / install of the app, then smoke-test the home screen, navigation, and sign-in flow for broken assets or runtime errors.');
    }
    if (catSet.has('config') || catSet.has('infra')) {
      verify.push('Confirm the new build deploys cleanly to the target environment and the service reports healthy; then load the app URL and check the landing screen.');
    }
    if (catSet.has('test')) {
      verify.push('Run the automated test suite for this repo and confirm it passes with no new failures.');
    }
    if (catSet.has('docs') && verify.length === 0) {
      verify.push('No UI change expected — skim the rendered docs for stale references.');
    }
    if (verify.length === 0) {
      verify.push('Smoke-test the app: open the home screen, navigate the main sections, and confirm nothing visibly regressed.');
    }
    return {
      shortHash: c.shortHash,
      subject: c.subject,
      jiraKeys: c.jiraKeys,
      features: [...featSet],
      categories: [...catSet],
      verifyOnScreen: verify,
    };
  });

  const headline = [];
  if (versionBumps && versionBumps.length) {
    const unique = [...new Set(versionBumps.map((v) => v.to))];
    headline.push(`Version bump detected — if the app surfaces a build/version number (About menu, footer, /version page), confirm it now reads: ${unique.join(', ')}.`);
  }
  if (allFeatures.size > 0) {
    const visibleFeatures = [...allFeatures].filter((f) => !['Project dependencies', 'Build / deployment', 'Deployment config'].includes(f));
    if (visibleFeatures.length) {
      headline.push(`Likely user-visible areas to retest: ${visibleFeatures.slice(0, 6).join(', ')}.`);
    }
  }

  const smokeChecks = [
    'The application loads at the expected URL and the login screen is reachable.',
    'After signing in, the primary dashboard / landing screen renders correctly.',
    'No new errors or warnings appear in the browser console during a basic walkthrough.',
    'Critical user flows for this product still complete end-to-end.',
  ];

  return { headline, byCommit, smokeChecks };
}

// Reduce a unified diff to compact human-readable bullet points:
//  - "renamed lib/old.js -> lib/new.js"
//  - "added 3 lines, removed 1 line"
//  - hunk header context (function/section name after @@)
export function summarizeDiff(diff, { maxBullets = 6 } = {}) {
  if (!diff) return [];
  const bullets = [];
  let added = 0, removed = 0;
  const hunkContexts = [];
  for (const line of diff.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++')) added += 1;
    else if (line.startsWith('-') && !line.startsWith('---')) removed += 1;
    else if (line.startsWith('@@')) {
      const ctx = line.replace(/^@@[^@]+@@\s*/, '').trim();
      if (ctx) hunkContexts.push(ctx);
    }
  }
  if (added || removed) bullets.push(`${added} line(s) added, ${removed} line(s) removed`);
  for (const ctx of hunkContexts.slice(0, maxBullets - bullets.length)) {
    bullets.push(`changes near: ${ctx}`);
  }
  return bullets;
}
