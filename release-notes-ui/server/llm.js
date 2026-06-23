/* LLM provider factory — switch providers via env vars.

   LLM_PROVIDER selects the implementation:
     - mock                (no creds, deterministic data-driven output)
     - hackdna             (OpenAI-compatible, https://hack.fyndna.com/api/v1)
     - openai_compatible   (any custom endpoint — set LLM_BASE_URL + LLM_API_KEY)
     - openai              (https://platform.openai.com/api-keys)
     - anthropic           (https://console.anthropic.com — Claude)
     - groq                (https://console.groq.com/keys)
     - ollama              (local: http://localhost:11434/v1)
*/

const PROVIDER_DEFAULTS = {
  hackdna:     { baseURL: 'https://hack.fyndna.com/api/v1',   model: 'deepseek/deepseek-v4-flash' },
  openai:      { baseURL: 'https://api.openai.com/v1',          model: 'gpt-4o-mini' },
  groq:        { baseURL: 'https://api.groq.com/openai/v1',    model: 'llama-3.3-70b-versatile' },
  ollama:      { baseURL: 'http://localhost:11434/v1',         model: 'llama3.1' },
  openai_compatible: { baseURL: '', model: '' },
};

function resolveSettings() {
  const provider = (process.env.LLM_PROVIDER || 'hackdna').toLowerCase();
  const defaults = PROVIDER_DEFAULTS[provider] || {};
  return {
    provider,
    baseURL:  process.env.LLM_BASE_URL  || defaults.baseURL  || '',
    model:    process.env.LLM_MODEL    || defaults.model    || '',
    apiKey:   process.env.LLM_API_KEY || '',
    temperature: parseFloat(process.env.LLM_TEMPERATURE) || 0.2,
    maxTokens:   parseInt(process.env.LLM_MAX_TOKENS, 10) || 4096,
    sourceEmail: process.env.X_SOURCE_EMAIL || '',
  };
}

async function callOpenAICompatible({ baseURL, model, apiKey, temperature, maxTokens, sourceEmail, systemPrompt, userPrompt }) {
  const url = `${baseURL.replace(/\/+$/, '')}/chat/completions`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (sourceEmail) headers['X-Source'] = sourceEmail;

  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: userPrompt });

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`LLM API ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callAnthropic({ apiKey, model, temperature, maxTokens, systemPrompt, userPrompt }) {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'user', content: systemPrompt });
  messages.push({ role: 'user', content: userPrompt });

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, temperature, messages }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anthropic API ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text || '';
}

export async function callLLM({ systemPrompt, userPrompt }) {
  const cfg = resolveSettings();

  if (cfg.provider === 'mock') {
    return `# \`cb/0.0.0-mock\` — Release Notes — N/A

## Release Overview
This is a mock release summary. \`LLM_PROVIDER\` is set to "mock" — no API call was made. Set \`LLM_PROVIDER\` to a real provider (e.g. \`hackdna\`, \`openai\`) to generate actual release notes.

## Features Delivered
- **Mock Feature 1** (simulated) — Demonstrates the feature section format. Replace with real feature descriptions.
- **Mock Feature 2** (simulated) — Demonstrates how grouped features with ticket references will appear in the generated document.

## Bug Fixes
- **Mock Fix** — No actual bugs in mock mode. This section will only be included when real bug tickets exist.

## Technical Improvements
- Mock improvement — Placeholder for technical debt, refactoring, or performance work.

## Impacted Components
- Mock component

## QA Focus Areas
- Smoke test the application end-to-end
- Verify no console errors on primary screens

## Risk Assessment
- **Overall Risk:** Low — Mock data only. No real code changes analysed.

## Jira Tickets
- **MOCK-001** — Mock ticket for demonstration | Type: Story | Status: Done | Priority: Medium
- **MOCK-002** — Another mock ticket | Type: Bug | Status: Done | Priority: High

---
*Generated in mock mode. Configure LLM_PROVIDER and credentials in .env to use the live LLM.*`;
  }

  if (cfg.provider === 'anthropic') {
    return callAnthropic({ ...cfg, systemPrompt, userPrompt });
  }

  return callOpenAICompatible({ ...cfg, systemPrompt, userPrompt });
}

/* Recursively extract plain text from an Atlassian Document Format (ADF) node. */
function extractADFText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.text) return node.text;
  if (node.attrs?.text) return node.attrs.text; // mention nodes
  if (node.type === 'hardBreak') return '\n';
  if (Array.isArray(node.content)) return node.content.map(extractADFText).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return '';
}

/** Convert a Jira ADF description or comment body to plain text. */
function adfToText(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value.type === 'doc' || value.content) return extractADFText(value);
  return String(value);
}

/* Build a detailed prompt from branch-diff data for the LLM. */
export function buildPrompt({ slug, selected, previous, commits = [], jiraTickets = [], fileDiffs = [], summary }) {
  const lines = [];
  const commitDates = commits.map((c) => c.date).filter(Boolean).sort();
  const period = commitDates.length > 1
    ? `${commitDates[0].slice(0, 10)} → ${commitDates[commitDates.length - 1].slice(0, 10)}`
    : commitDates.length === 1
      ? commitDates[0].slice(0, 10)
      : 'N/A';
  lines.push(`# \`${selected.name}\` — Release Notes — ${period}`);
  lines.push('');
  lines.push(`**Selected branch:** \`${selected.name}\` (${(selected.hash || '').slice(0, 8)})`);
  lines.push(`**Previous branch:** \`${previous.name}\` (${(previous.hash || '').slice(0, 8)})`);
  if (summary?.totals) {
    const t = summary.totals;
    lines.push(`**Scope:** ${t.commits} commits · ${t.files} files changed · +${t.linesAdded}/−${t.linesRemoved} · ${t.tickets} Jira tickets`);
  }
  lines.push('');

  if (jiraTickets.length > 0) {
    lines.push('## Jira Tickets');
    for (const tk of jiraTickets) {
      lines.push(`### ${tk.key} — ${tk.summary || '(no summary)'}`);
      lines.push(`- **Status:** ${tk.status || '—'}`);
      lines.push(`- **Type:** ${tk.issueType || '—'}`);
      lines.push(`- **Priority:** ${tk.priority || '—'}`);
      lines.push(`- **Assignee:** ${tk.assignee || '—'}`);
      lines.push(`- **Labels:** ${(tk.labels || []).join(', ') || '—'}`);
      if (tk.description) {
        const cleaned = adfToText(tk.description);
        if (cleaned) lines.push(`- **Description:** ${cleaned}`);
      }
      if (tk.comment && tk.comment.length > 0) {
        for (const c of tk.comment.slice(0, 5)) {
          const body = adfToText(c.body);
          if (body) lines.push(`- **Comment (${c.author?.displayName || 'unknown'}):** ${body}`);
        }
      }
      lines.push('');
    }
  }

  if (commits.length > 0) {
    lines.push('## Commits');
    for (const c of commits) {
      const keys = c.jiraKeys?.length ? ` [${c.jiraKeys.join(', ')}]` : '';
      lines.push(`- \`${c.shortHash}\`${keys} ${c.subject} — ${c.author || 'unknown'}`);
    }
    lines.push('');
  }

  if (fileDiffs.length > 0) {
    lines.push('## Files Changed (with Code Diff Excerpts)');
    for (const fd of fileDiffs) {
      lines.push(`### ${fd.path}`);
      lines.push(`- **Status:** ${fd.status} · **Category:** ${fd.category || 'other'} · **+${fd.linesAdded}/−${fd.linesRemoved}**`);
      if (fd.bullets?.length > 0) {
        for (const b of fd.bullets) lines.push(`- ${b}`);
      }
      if (fd.diff) {
        const excerpt = fd.diff.split('\n').slice(0, 30).join('\n');
        lines.push('```diff');
        lines.push(excerpt);
        if (fd.diff.split('\n').length > 30) lines.push('... (diff truncated)');
        lines.push('```');
      }
      lines.push('');
    }
  }

  if (summary?.versionBumps?.length > 0) {
    lines.push('## Version / Config Bumps');
    for (const v of summary.versionBumps) {
      lines.push(`- ${v.key}: ${v.from} → ${v.to} (${v.path})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}