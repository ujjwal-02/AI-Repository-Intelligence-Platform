// Thin client over the Express backend.
// In dev, Vite proxies /api/* to http://localhost:5174.

async function get(path) {
  const res = await fetch(path);
  return handleJson(res);
}

async function post(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleJson(res);
}

async function handleJson(res) {
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(body?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export const api = {
  health: () => get('/api/health'),
  repos: () => get('/api/bitbucket/repos'),
  branches: (slug) => get(`/api/bitbucket/repos/${encodeURIComponent(slug)}/branches`),
  pullRequests: (slug, state = 'OPEN') =>
    get(`/api/bitbucket/repos/${encodeURIComponent(slug)}/pullrequests?state=${state}`),
  branchDiff: (slug, branch, targetBranch) => {
    let url = `/api/bitbucket/repos/${encodeURIComponent(slug)}/branch-diff?branch=${encodeURIComponent(branch)}`;
    if (targetBranch) url += `&targetBranch=${encodeURIComponent(targetBranch)}`;
    return get(url);
  },
  jiraProjects: () => get('/api/jira/projects'),
  jiraIssues: (projectKey) =>
    get(`/api/jira/issues${projectKey ? `?projectKey=${encodeURIComponent(projectKey)}` : ''}`),
  publishToConfluence: ({ slug, data, title, spaceKey, document }) =>
    post('/api/confluence/publish', { slug, data, title, spaceKey, document }),
  generateSummary: ({ slug, data }) =>
    post('/api/llm/generate-summary', { slug, data }),
};
