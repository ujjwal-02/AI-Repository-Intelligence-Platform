import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import {
  listAllRepos,
  listBranches,
  listPullRequests,
  listBranchesByPrefix,
  listCommitsBetween,
  getDiffstat,
  getDiffText,
  getCommitDiffstat,
  listJiraProjects,
  searchJiraIssues,
  getJiraIssue,
  probeJira,
  createConfluencePage,
} from './atlassian.js';
import { categorizeFile, extractVersionBumps, summarizeDiff, strictJiraKeys, buildQAPlan } from './summary.js';
import { buildPageTitle, markdownToAdf } from './confluence.js';
import { callLLM, buildPrompt } from './llm.js';

function prefixOfBranch(name) {
  const slash = name.indexOf('/');
  return slash === -1 ? null : name.slice(0, slash);
}

const app = express();
app.use(cors());
app.use(express.json({limit:'50mb'}));

const WORKSPACE = process.env.BITBUCKET_WORKSPACE;

function handleError(res, err) {
  const status = err.status || 500;
  res.status(status).json({
    error: err.message,
    upstream: err.body || null,
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    workspace: WORKSPACE,
    bitbucketConfigured: Boolean(process.env.BITBUCKET_API_TOKEN),
    jiraConfigured: Boolean(process.env.JIRA_API_TOKEN),
  });
});

app.get('/api/bitbucket/repos', async (_req, res) => {
  try {
    const data = await listAllRepos({ workspace: WORKSPACE });
    const repos = (data.values || []).map((r) => ({
      slug: r.slug,
      name: r.name,
      description: r.description || '',
      mainBranch: r.mainbranch?.name || null,
      updatedOn: r.updated_on,
    }));
    repos.sort((a, b) => a.name.localeCompare(b.name));
    res.json({
      workspace: WORKSPACE,
      total: repos.length,
      pagesFetched: data.pages,
      repos,
    });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/bitbucket/repos/:slug/branches', async (req, res) => {
  try {
    const data = await listBranches({ workspace: WORKSPACE, slug: req.params.slug });
    const branches = (data.values || []).map((b) => ({
      name: b.name,
      hash: b.target?.hash?.slice(0, 8) || null,
      date: b.target?.date || null,
      author: b.target?.author?.raw || null,
    }));
    res.json({ slug: req.params.slug, total: branches.length, branches });
  } catch (err) {
    handleError(res, err);
  }
});

// Per-file diff char cap so large generated files don't blow up the modal.
const DIFF_CHAR_CAP = 40000;
const MAX_FILES_WITH_DIFF = 60;

function truncateDiff(text) {
  if (!text || text.length <= DIFF_CHAR_CAP) return { diff: text || '', truncated: false };
  return {
    diff: text.slice(0, DIFF_CHAR_CAP) + `\n\n... [truncated after ${DIFF_CHAR_CAP} chars] ...\n`,
    truncated: true,
  };
}

// Compare a prefixed branch (e.g. cb/3.9.99-client) against the *previous*
// branch with the same prefix. Returns the full release-notes payload used
// to render the in-app documentation: commits, Jira tickets (enriched),
// per-file diffs, ticket->files map, version bumps, and category summary.
app.get('/api/bitbucket/repos/:slug/branch-diff', async (req, res) => {
  try {
    const slug = req.params.slug;
    const branch = req.query.branch;
    const targetBranch = req.query.targetBranch || null;
    if (!branch) {
      return res.status(400).json({ error: 'Missing required query param: branch' });
    }
    const prefix = prefixOfBranch(branch);
    if (!prefix) {
      return res.status(400).json({
        error: `Branch "${branch}" has no /-prefix; comparison requires a prefix like cb/ or release/.`,
      });
    }

    const branchesResp = await listBranchesByPrefix({ workspace: WORKSPACE, slug, prefix, pagelen: 50 });
    const branches = branchesResp.values || [];
    const selectedIdx = branches.findIndex((b) => b.name === branch);
    if (selectedIdx === -1) {
      return res.status(404).json({
        error: `Branch "${branch}" not found in first 50 ${prefix}/* branches sorted by date.`,
      });
    }
    const selected = branches[selectedIdx];
    const previous = targetBranch
      ? branches.find((b) => b.name === targetBranch) || null
      : branches[selectedIdx + 1] || null;
    if (!previous) {
      return res.status(404).json({ error: `No previous ${prefix}/* branch exists before "${branch}".` });
    }

    const commitsResp = await listCommitsBetween({
      workspace: WORKSPACE, slug, head: selected.name, base: previous.name, pagelen: 100,
    });
    const commitsRaw = commitsResp.values || [];

    // For each commit, fetch its individual diffstat in parallel so we can build a
    // commit -> files map (and from there a jiraKey -> files map). Failures are isolated.
    const commitFiles = await Promise.all(
      commitsRaw.map(async (c) => {
        try {
          const d = await getCommitDiffstat({ workspace: WORKSPACE, slug, hash: c.hash, pagelen: 200 });
          return (d.values || []).map((v) => v.new?.path || v.old?.path).filter(Boolean);
        } catch { return []; }
      })
    );
    const commits = commitsRaw.map((c, i) => {
      const fullMsg = c.message || '';
      const subject = fullMsg.split('\n')[0];
      // Strict candidate keys (2-10 letters, non-zero number). These get validated
      // against Jira below; only validated keys are surfaced to the UI.
      const candidateKeys = strictJiraKeys(fullMsg);
      return {
        hash: c.hash,
        shortHash: c.hash.slice(0, 8),
        date: c.date,
        author: c.author?.user?.display_name || c.author?.raw || null,
        subject,
        message: fullMsg,
        candidateJiraKeys: candidateKeys,
        jiraKeys: [], // populated after validation
        files: commitFiles[i],
      };
    });
    const candidateJiraKeys = [...new Set(commits.flatMap((c) => c.candidateJiraKeys))];

    // Files changed across the whole range.
    const statResp = await getDiffstat({
      workspace: WORKSPACE, slug, head: selected.name, base: previous.name, pagelen: 200,
    });
    const filesChanged = (statResp.values || []).map((v) => ({
      status: v.status,
      linesAdded: v.lines_added || 0,
      linesRemoved: v.lines_removed || 0,
      path: v.new?.path || v.old?.path || null,
      oldPath: v.old?.path || null,
      category: categorizeFile(v.new?.path || v.old?.path),
    }));

    // Fetch per-file unified diffs in parallel, capped to avoid runaway payloads.
    const filesForDiff = filesChanged.filter((f) => f.path).slice(0, MAX_FILES_WITH_DIFF);
    const fileDiffs = await Promise.all(
      filesForDiff.map(async (f) => {
        try {
          const raw = await getDiffText({
            workspace: WORKSPACE, slug, head: selected.name, base: previous.name, path: f.path,
          });
          const { diff, truncated } = truncateDiff(raw);
          return {
            path: f.path,
            status: f.status,
            category: f.category,
            linesAdded: f.linesAdded,
            linesRemoved: f.linesRemoved,
            diff,
            truncated,
            versionBumps: extractVersionBumps(raw),
            bullets: summarizeDiff(raw),
          };
        } catch (e) {
          return { path: f.path, status: f.status, category: f.category, diff: '', error: e.message };
        }
      })
    );

    // Validate candidate Jira keys.
    //  - Probe Jira once. If the probe fails (token has no Jira scope or no auth),
    //    we cannot tell apart "issue does not exist" from "permission denied",
    //    so we surface candidates as 'unknown' rather than dropping them silently.
    //  - If the probe succeeds, we trust per-issue lookups: 200 => valid, 404 => invalid.
    const jiraSite = process.env.JIRA_SITE_NAME;
    const jiraUrl = (key) => (jiraSite ? `https://${jiraSite}.atlassian.net/browse/${key}` : null);
    const probe = await probeJira();
    const jiraTicketsAll = await Promise.all(
      candidateJiraKeys.map(async (key) => {
        if (!probe.ok) {
          return { key, url: jiraUrl(key), validity: 'unknown', error: `Jira lookup unavailable (${probe.message || 'no auth'}).` };
        }
        const issue = await getJiraIssue(key);
        if (issue?._error) {
          const validity = issue._error.status === 404 ? 'invalid' : 'unknown';
          return { key, url: jiraUrl(key), validity, error: issue._error.message, status: issue._error.status };
        }
        const f = issue.fields || {};
        return {
          key,
          url: jiraUrl(key),
          validity: 'valid',
          summary: f.summary || null,
          description: f.description || null,
          comment: f.comment?.comments || null,
          status: f.status?.name || null,
          statusCategory: f.status?.statusCategory?.name || null,
          issueType: f.issuetype?.name || null,
          priority: f.priority?.name || null,
          assignee: f.assignee?.displayName || null,
          reporter: f.reporter?.displayName || null,
          labels: f.labels || [],
          components: (f.components || []).map((c) => c.name),
          fixVersions: (f.fixVersions || []).map((v) => v.name),
          updated: f.updated || null,
        };
      })
    );
    // Surface only validated (or yet-unverifiable) tickets; drop confirmed-invalid ones.
    const jiraTickets = jiraTicketsAll.filter((t) => t.validity !== 'invalid');
    const allJiraKeys = jiraTickets.map((t) => t.key);
    const allowedKeySet = new Set(allJiraKeys);

    // Strip dropped keys from each commit, then build the ticket->files mapping.
    for (const c of commits) {
      c.jiraKeys = c.candidateJiraKeys.filter((k) => allowedKeySet.has(k));
      delete c.candidateJiraKeys;
    }
    const ticketToFilesMap = {};
    for (const c of commits) {
      for (const k of c.jiraKeys) {
        ticketToFilesMap[k] = ticketToFilesMap[k] || new Set();
        for (const f of c.files) ticketToFilesMap[k].add(f);
      }
    }
    const ticketsToFiles = Object.fromEntries(
      Object.entries(ticketToFilesMap).map(([k, s]) => [k, [...s]])
    );

    // Coarse category roll-up for the QA checklist.
    const categories = {};
    let totalAdded = 0, totalRemoved = 0;
    for (const f of filesChanged) {
      const c = f.category || 'other';
      categories[c] = categories[c] || { files: [], linesAdded: 0, linesRemoved: 0 };
      categories[c].files.push(f.path);
      categories[c].linesAdded += f.linesAdded;
      categories[c].linesRemoved += f.linesRemoved;
      totalAdded += f.linesAdded;
      totalRemoved += f.linesRemoved;
    }

    // Cross-file version-bump roll-up (handy headline for QA + release notes).
    const versionBumps = fileDiffs.flatMap((fd) =>
      (fd.versionBumps || []).map((vb) => ({ ...vb, path: fd.path }))
    );

    const qaPlan = buildQAPlan({ commits, fileDiffs, versionBumps });

    res.json({
      slug,
      selected: {
        name: selected.name, hash: selected.target?.hash || null, date: selected.target?.date || null,
      },
      previous: {
        name: previous.name, hash: previous.target?.hash || null, date: previous.target?.date || null,
      },
      commits,
      jiraKeys: allJiraKeys,
      jiraTickets,
      jiraProbe: probe,
      droppedJiraKeys: jiraTicketsAll.filter((t) => t.validity === 'invalid').map((t) => t.key),
      ticketsToFiles,
      filesChanged,
      fileDiffs,
      propertiesDiffs: fileDiffs.filter((f) => f.path && f.path.endsWith('.properties')),
      qaPlan,
      summary: {
        totals: {
          commits: commits.length,
          files: filesChanged.length,
          linesAdded: totalAdded,
          linesRemoved: totalRemoved,
          tickets: allJiraKeys.length,
        },
        categories,
        versionBumps,
      },
    });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/bitbucket/repos/:slug/pullrequests', async (req, res) => {
  try {
    const state = (req.query.state || 'OPEN').toUpperCase();
    const data = await listPullRequests({
      workspace: WORKSPACE,
      slug: req.params.slug,
      state,
    });
    const prs = (data.values || []).map((p) => ({
      id: p.id,
      title: p.title,
      state: p.state,
      author: p.author?.display_name || null,
      source: p.source?.branch?.name || null,
      destination: p.destination?.branch?.name || null,
      createdOn: p.created_on,
      updatedOn: p.updated_on,
      url: p.links?.html?.href || null,
    }));
    res.json({ slug: req.params.slug, state, total: prs.length, pullRequests: prs });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/jira/projects', async (_req, res) => {
  try {
    const data = await listJiraProjects();
    const projects = (data.values || []).map((p) => ({
      key: p.key,
      name: p.name,
      projectTypeKey: p.projectTypeKey,
    }));
    res.json({ total: projects.length, projects });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/jira/issues', async (req, res) => {
  try {
    const data = await searchJiraIssues({
      projectKey: req.query.projectKey,
      maxResults: Number(req.query.maxResults) || 50,
    });
    const issues = (data.issues || []).map((i) => ({
      key: i.key,
      summary: i.fields?.summary,
      status: i.fields?.status?.name,
      assignee: i.fields?.assignee?.displayName || null,
      priority: i.fields?.priority?.name || null,
      issueType: i.fields?.issuetype?.name || null,
      updated: i.fields?.updated,
    }));
    res.json({ total: data.total ?? issues.length, issues });
  } catch (err) {
    handleError(res, err);
  }
});

// Generate an LLM-powered release summary document from branch-diff data.
// The client posts the already-fetched payload so we don't re-do Bitbucket/Jira calls.
// The LLM analyses commits, Jira tickets (with descriptions/comments), and file diffs
// to produce a clear, feature-focused summary suitable for QA, PMs, and stakeholders.
app.post('/api/llm/generate-summary', async (req, res) => {
  try {
    const { slug, data } = req.body || {};
    if (!slug || !data || !data.selected || !data.previous) {
      return res.status(400).json({ error: 'Missing slug or branch-diff data in request body.' });
    }

    const systemPrompt = `You are a senior release engineer. Generate professional release notes in Markdown.

Use ALL of: commit messages, code diff excerpts, Jira summaries, and linked Confluence pages.
Do NOT only repeat commit messages — infer real functionality and business impact from diffs.

Structure your output EXACTLY with these sections (use Markdown headings):
# {branch_name} — Release Notes — {date}

## Release Overview
(2-3 sentence executive summary covering the scope, purpose, and key highlights of this release)

## Features Delivered
Include this section only if there are feature/story tickets. For each, describe:
- What was built and why
- Key areas/components affected
- Business or user impact

Present each feature as a descriptive line with the ticket key, NOT a raw markdown table.

## Bug Fixes
Include this section only if there are bug tickets. For each fix, describe:
- What the issue was
- What changed to fix it
- Impact on users

Present each fix as a descriptive line with the ticket key, NOT a raw markdown table.

## Technical Improvements

## Impacted Components

## QA Focus Areas

## Risk Assessment

## Jira Tickets
List each Jira ticket in an easy-to-scan descriptive format (NOT a markdown table):
- **{key}** — {summary} | Type: {type} | Status: {status} | Priority: {priority}

Group tickets logically (features together, bugs together, etc.) so the reader can quickly understand what was done.

Be factual. If evidence is weak, say so. Include Confluence doc links where provided.`;

    const userPrompt = buildPrompt({ slug, ...data });

    const document = await callLLM({ systemPrompt, userPrompt });

    res.json({
      ok: true,
      slug,
      selected: data.selected.name,
      previous: data.previous.name,
      document,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Publish an LLM-generated release notes document to Confluence.
// The client provides the pre-generated markdown `document` along with
// branch-diff metadata for the page title and space.
// Converts markdown to Atlassian Document Format (ADF) for Fabric editor compatibility.
app.post('/api/confluence/publish', async (req, res) => {
  try {
    const { slug, data, spaceKey, title, document } = req.body || {};
    if (!slug || !data || !data.selected || !data.previous) {
      return res.status(400).json({ error: 'Missing slug or branch-diff data in request body.' });
    }
    if (!document) {
      return res.status(400).json({ error: 'Missing document — publish requires an LLM-generated release notes document.' });
    }
    const space = spaceKey || process.env.CONFLUENCE_SPACE_KEY;
    if (!space) {
      return res.status(400).json({ error: 'Confluence space key not configured (set CONFLUENCE_SPACE_KEY in .env or pass spaceKey).' });
    }
    const pageTitle = title || buildPageTitle({ slug, data });
    const adfDoc = markdownToAdf(document);

    const page = await createConfluencePage({ spaceKey: space, title: pageTitle, adfDoc });
    res.json({ ...page, spaceKey: space });
  } catch (err) {
    handleError(res, err);
  }
});

const PORT = Number(process.env.PORT) || 5174;
app.listen(PORT, () => {
  console.log(`[release-notes] API listening on http://localhost:${PORT}`);
  console.log(`  workspace=${WORKSPACE}`);
});
