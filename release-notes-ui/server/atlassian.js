// Thin wrappers around Bitbucket Cloud v2.0 and Jira Cloud v3 REST APIs.
// Auth: HTTP Basic with email + ATATT... API token (same credentials the MCP servers use).

const BB_BASE = 'https://api.bitbucket.org/2.0';
const JIRA_BASE_TPL = (site) => `https://${site}.atlassian.net`;

function basicAuth(email, token) {
  return 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
}

async function request(url, auth) {
  const res = await fetch(url, {
    headers: { Authorization: auth, Accept: 'application/json' },
  });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`Upstream ${res.status} ${res.statusText}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

// ---------- Bitbucket ----------

export function bbAuth() {
  const email = process.env.ATLASSIAN_USER_EMAIL;
  const token = process.env.BITBUCKET_API_TOKEN;
  if (!email || !token) throw new Error('Bitbucket credentials missing in .env');
  return basicAuth(email, token);
}

export async function listRepos({ workspace, page = 1, pagelen = 100 }) {
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}?pagelen=${pagelen}&page=${page}&fields=values.slug,values.name,values.description,values.updated_on,values.mainbranch.name,next,page,size`;
  return request(url, bbAuth());
}

// Fetch every repo by following the `next` link. Hard-capped to avoid runaway loops.
export async function listAllRepos({ workspace, maxPages = 50 }) {
  const auth = bbAuth();
  const fields = 'values.slug,values.name,values.description,values.updated_on,values.mainbranch.name,next,size';
  let url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}?pagelen=100&fields=${encodeURIComponent(fields)}`;
  const all = [];
  let pages = 0;
  let size = null;
  while (url && pages < maxPages) {
    const page = await request(url, auth);
    if (size === null && typeof page.size === 'number') size = page.size;
    if (Array.isArray(page.values)) all.push(...page.values);
    url = page.next || null;
    pages += 1;
  }
  return { values: all, size: size ?? all.length, pages };
}

export async function listBranches({ workspace, slug, pagelen = 50 }) {
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/refs/branches?pagelen=${pagelen}&sort=-target.date&fields=values.name,values.target.hash,values.target.date,values.target.author.raw,next,size`;
  return request(url, bbAuth());
}

export async function listPullRequests({ workspace, slug, state = 'OPEN', pagelen = 25 }) {
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/pullrequests?state=${state}&pagelen=${pagelen}&fields=values.id,values.title,values.state,values.author.display_name,values.source.branch.name,values.destination.branch.name,values.created_on,values.updated_on,values.links.html.href,next,size`;
  return request(url, bbAuth());
}

// Branches matching a prefix like "cb" or "release", sorted newest tip-commit first.
export async function listBranchesByPrefix({ workspace, slug, prefix, pagelen = 50 }) {
  const q = encodeURIComponent(`name ~ "${prefix}/"`);
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/refs/branches?q=${q}&pagelen=${pagelen}&sort=-target.date&fields=values.name,values.target.hash,values.target.date,size`;
  return request(url, bbAuth());
}

// Commits reachable from `head` but not from `base`. Mirrors `git log base..head`.
export async function listCommitsBetween({ workspace, slug, head, base, pagelen = 100 }) {
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/commits?include=${encodeURIComponent(head)}&exclude=${encodeURIComponent(base)}&pagelen=${pagelen}&fields=values.hash,values.date,values.message,values.author.raw,values.author.user.display_name,next`;
  return request(url, bbAuth());
}

// File-by-file summary between two refs (status, lines_added, lines_removed, paths).
export async function getDiffstat({ workspace, slug, head, base, pagelen = 200 }) {
  const spec = encodeURIComponent(`${head}..${base}`);
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/diffstat/${spec}?pagelen=${pagelen}&fields=values.status,values.lines_added,values.lines_removed,values.old.path,values.new.path,next,size`;
  return request(url, bbAuth());
}

// Unified diff text scoped to a single path (Bitbucket returns text/plain, not JSON).
export async function getDiffText({ workspace, slug, head, base, path }) {
  const spec = encodeURIComponent(`${head}..${base}`);
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/diff/${spec}?path=${encodeURIComponent(path)}`;
  const res = await fetch(url, { headers: { Authorization: bbAuth() } });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Bitbucket diff ${res.status} ${res.statusText}`);
    err.status = res.status;
    err.body = text.slice(0, 400);
    throw err;
  }
  return text;
}

// Diffstat for a single commit -> the files that commit touched.
export async function getCommitDiffstat({ workspace, slug, hash, pagelen = 200 }) {
  const url = `${BB_BASE}/repositories/${encodeURIComponent(workspace)}/${encodeURIComponent(slug)}/diffstat/${encodeURIComponent(hash)}?pagelen=${pagelen}&fields=values.status,values.lines_added,values.lines_removed,values.old.path,values.new.path,size`;
  return request(url, bbAuth());
}

// ---------- Jira ----------

export function jiraAuth() {
  const email = process.env.ATLASSIAN_USER_EMAIL;
  const token = process.env.JIRA_API_TOKEN;
  if (!email || !token) throw new Error('Jira credentials missing in .env');
  return basicAuth(email, token);
}

export function jiraBase() {
  const site = process.env.JIRA_SITE_NAME;
  if (!site) throw new Error('JIRA_SITE_NAME missing in .env');
  return JIRA_BASE_TPL(site);
}

export async function listJiraProjects() {
  const url = `${jiraBase()}/rest/api/3/project/search?maxResults=100`;
  return request(url, jiraAuth());
}

// Cheap probe: does this token / site combination return data for any Jira REST call?
// We try /myself, which is the canonical "are you authenticated" endpoint.
// Returns { ok: bool, status, message } — never throws.
export async function probeJira() {
  try {
    const url = `${jiraBase()}/rest/api/3/myself`;
    const res = await fetch(url, { headers: { Authorization: jiraAuth(), Accept: 'application/json' } });
    return { ok: res.ok, status: res.status, message: res.ok ? null : `${res.status} ${res.statusText}` };
  } catch (e) {
    return { ok: false, status: 0, message: e.message };
  }
}

// Single issue lookup. Returns null on 404 / auth scope issues so callers can degrade gracefully.
export async function getJiraIssue(issueKey) {
  const fields = 'summary,description,status,issuetype,priority,assignee,reporter,labels,components,fixVersions,updated,comment';
  const url = `${jiraBase()}/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${fields}`;
  try {
    return await request(url, jiraAuth());
  } catch (err) {
    return { _error: { status: err.status || 0, message: err.message } };
  }
}

// ---------- Confluence ----------
//
// Confluence Cloud shares Atlassian auth with Jira. The v1 content API accepts a
// space key directly (including personal spaces like "~7120..."), which keeps us
// from needing a separate key->id resolution step.
// Uses Atlassian Document Format (ADF) for Fabric editor compatibility.

export function confluenceBase() {
  const site = process.env.JIRA_SITE_NAME;
  if (!site) throw new Error('JIRA_SITE_NAME missing in .env');
  return `https://${site}.atlassian.net/wiki`;
}

export async function createConfluencePage({ spaceKey, title, adfDoc, parentId }) {
  const url = `${confluenceBase()}/rest/api/content`;
  const body = {
    type: 'page',
    title,
    space: { key: spaceKey },
    body: { atlas_doc_format: { value: JSON.stringify(adfDoc), representation: 'atlas_doc_format' } },
  };
  if (parentId) body.ancestors = [{ id: parentId }];
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: jiraAuth(),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`Confluence ${res.status} ${res.statusText}`);
    err.status = res.status;
    err.body = parsed;
    throw err;
  }
  const base = parsed?._links?.base || confluenceBase();
  const webui = parsed?._links?.webui || `/pages/${parsed?.id || ''}`;
  return { id: parsed?.id || null, url: base + webui, title: parsed?.title || title };
}

export async function searchJiraIssues({ projectKey, maxResults = 50 }) {
  const jql = projectKey ? `project = "${projectKey}" ORDER BY updated DESC` : 'ORDER BY updated DESC';
  const body = {
    jql,
    fields: ['summary', 'description', 'status', 'assignee', 'priority', 'issuetype', 'updated'],
    maxResults,
  };
  const res = await fetch(`${jiraBase()}/rest/api/3/search/jql`, {
    method: 'POST',
    headers: {
      Authorization: jiraAuth(),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`Jira ${res.status} ${res.statusText}`);
    err.status = res.status;
    err.body = parsed;
    throw err;
  }
  return parsed;
}
