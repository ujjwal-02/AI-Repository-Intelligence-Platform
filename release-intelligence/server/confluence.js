// Convert markdown and branch-diff payloads into Atlassian Document Format (ADF).
// ADF is the native JSON format for Confluence Cloud's Fabric editor, which
// rejects Storage Format XHTML containing macros like code blocks and hr rules.

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function buildPageTitle({ slug, data }) {
  const version = (data.selected.name || '').includes('/')
    ? data.selected.name.slice(data.selected.name.indexOf('/') + 1)
    : data.selected.name;
  return `Release Notes — ${version} — ${slug}`;
}

function jiraUrlFor(key) {
  const site = process.env.JIRA_SITE_NAME;
  return site ? `https://${site}.atlassian.net/browse/${key}` : null;
}

// ---- ADF node helpers ----

function text(t, marks) {
  return { type: 'text', text: String(t), ...(marks ? { marks } : {}) };
}

function hardBreak() {
  return { type: 'hardBreak' };
}

function inlineCode(t) {
  return text(t, [{ type: 'code' }]);
}

function strong(t) {
  return text(t, [{ type: 'strong' }]);
}

function em(t) {
  return text(t, [{ type: 'em' }]);
}

function link(t, href) {
  return text(t, [{ type: 'link', attrs: { href } }]);
}

function heading(level, content) {
  return { type: 'heading', attrs: { level }, content };
}

function paragraph(content) {
  return { type: 'paragraph', content };
}

function bulletList(items) {
  return { type: 'bulletList', content: items.map((li) => ({ type: 'listItem', content: [paragraph(li)] })) };
}

function codeBlock(lang, codeText) {
  return { type: 'codeBlock', attrs: { language: lang || 'text' }, content: [text(codeText)] };
}

function rule() {
  return { type: 'rule' };
}

function tableRow(cells, header) {
  const cellType = header ? 'tableHeader' : 'tableCell';
  return { type: 'tableRow', content: cells.map((c) => ({ type: cellType, content: [typeof c === 'string' ? text(c) : c].flat() })) };
}

function table(headerRow, rows) {
  const hdr = tableRow(headerRow, true);
  const data = rows.map((r) => tableRow(r, false));
  return { type: 'table', content: [hdr, ...data] };
}

// ---- Inline markdown parser ----

function parseInlineToAdf(s) {
  const nodes = [];
  let i = 0;
  while (i < s.length) {
    if (s.substring(i, i + 2) === '**') {
      const end = s.indexOf('**', i + 2);
      if (end !== -1) {
        nodes.push(text(s.substring(i + 2, end), [{ type: 'strong' }]));
        i = end + 2;
        continue;
      }
    }
    if (s[i] === '*' && s[i + 1] !== '*') {
      const end = s.indexOf('*', i + 1);
      if (end !== -1) {
        nodes.push(text(s.substring(i + 1, end), [{ type: 'em' }]));
        i = end + 1;
        continue;
      }
    }
    if (s[i] === '`') {
      const end = s.indexOf('`', i + 1);
      if (end !== -1) {
        nodes.push(text(s.substring(i + 1, end), [{ type: 'code' }]));
        i = end + 1;
        continue;
      }
    }
    if (s[i] === '[') {
      const cb = s.indexOf(']', i + 1);
      if (cb !== -1 && s[cb + 1] === '(') {
        const cp = s.indexOf(')', cb + 2);
        if (cp !== -1) {
          nodes.push(link(s.substring(i + 1, cb), s.substring(cb + 2, cp)));
          i = cp + 1;
          continue;
        }
      }
    }
    let j = i + 1;
    while (j < s.length && s[j] !== '*' && s[j] !== '`' && s[j] !== '[') j++;
    nodes.push(text(s.substring(i, j)));
    i = j;
  }
  return nodes;
}

// ---- Markdown → ADF ----

export function markdownToAdf(md) {
  const lines = md.split('\n');
  const content = [];
  let bullet = null;

  function flushBullet() {
    if (bullet) { content.push(bullet); bullet = null; }
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) { flushBullet(); continue; }

    if (trimmed.startsWith('```')) {
      flushBullet();
      const lang = trimmed.slice(3).trim() || 'text';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      content.push(codeBlock(lang, codeLines.join('\n')));
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
    if (hMatch) {
      flushBullet();
      content.push(heading(hMatch[1].length, parseInlineToAdf(hMatch[2])));
      continue;
    }

    const liMatch = trimmed.match(/^[-*]\s+(.+)/);
    if (liMatch) {
      if (!bullet) bullet = { type: 'bulletList', content: [] };
      bullet.content.push({ type: 'listItem', content: [paragraph(parseInlineToAdf(liMatch[1]))] });
      continue;
    }

    if (/^-{3,}$/.test(trimmed)) {
      flushBullet();
      content.push(rule());
      continue;
    }

    flushBullet();
    let paraText = trimmed;
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || /^```/.test(next) || /^#/.test(next) || /^[-*]\s/.test(next) || /^-{3,}$/.test(next)) { i--; break; }
      paraText += ' ' + next;
      i++;
    }
    content.push(paragraph(parseInlineToAdf(paraText)));
  }

  flushBullet();
  return { version: 1, type: 'doc', content };
}

// ---- Branch-diff data → ADF ----

export function buildAdfFromBranchDiff({ slug, data }) {
  const content = [];
  const t = data.summary.totals;

  content.push(heading(2, [text('Range')]));
  content.push(paragraph([
    strong('Repository: '), inlineCode(esc(slug)), hardBreak(),
    strong('Selected: '), inlineCode(esc(data.selected.name)),
    text(' (' + (data.selected.hash || '').slice(0, 8) + ') — ' + esc(data.selected.date || '')),
    hardBreak(),
    strong('Previous: '), inlineCode(esc(data.previous.name)),
    text(' (' + (data.previous.hash || '').slice(0, 8) + ') — ' + esc(data.previous.date || '')),
  ]));

  content.push(heading(2, [text('Overview')]));
  content.push(paragraph([text(`${t.commits} commits · ${t.files} files · +${t.linesAdded} / −${t.linesRemoved} · ${t.tickets} Jira tickets`)]));

  if ((data.summary.versionBumps || []).length) {
    content.push(heading(3, [text('Version / config bumps')]));
    content.push(table(
      [text('Key'), text('From'), text('To'), text('File')],
      data.summary.versionBumps.map((v) => [
        inlineCode(esc(v.key)),
        inlineCode(esc(v.from)),
        inlineCode(esc(v.to)),
        inlineCode(esc(v.path)),
      ])
    ));
  }

  if ((data.jiraTickets || []).length) {
    content.push(heading(2, [text('Jira tickets')]));
    content.push(table(
      [text('Key'), text('Summary'), text('Status'), text('Type'), text('Priority'), text('Assignee')],
      data.jiraTickets.map((tk) => {
        const url = tk.url || jiraUrlFor(tk.key);
        const keyCell = url ? link(esc(tk.key), url) : text(esc(tk.key));
        const summary = tk.summary || (tk.error ? `(${tk.error})` : '');
        return [
          keyCell,
          text(esc(summary)),
          text(esc(tk.status || '')),
          text(esc(tk.issueType || '')),
          text(esc(tk.priority || '')),
          text(esc(tk.assignee || '')),
        ];
      })
    ));
  }

  content.push(heading(2, [text(`Commits (${data.commits.length})`)]));
  if (data.commits.length === 0) {
    content.push(paragraph([em('No commits between these branches.')]));
  } else {
    const items = data.commits.map((c) => {
      const keys = (c.jiraKeys || []).length
        ? ' [' + c.jiraKeys.map((k) => {
            const u = jiraUrlFor(k);
            return u ? `[${esc(k)}](${u})` : esc(k);
          }).join(', ') + ']'
        : '';
      const line = `${esc(c.shortHash)}${keys} ${esc(c.subject)} *— ${esc(c.author || 'unknown')}*`;
      return parseInlineToAdf(line);
    });
    content.push(bulletList(items));
  }

  if (data.qaPlan) {
    content.push(heading(2, [text('QA — what to test on screen')]));
    if ((data.qaPlan.headline || []).length) {
      content.push(bulletList(data.qaPlan.headline.map((h) => [text(esc(h))])));
    }
    if ((data.qaPlan.byCommit || []).length) {
      content.push(heading(3, [text('Per-commit verification')]));
      for (const e of data.qaPlan.byCommit) {
        const keys = (e.jiraKeys || []).length ? ' [' + e.jiraKeys.join(', ') + ']' : '';
        content.push(heading(4, parseInlineToAdf(`${esc(e.shortHash)}${keys} ${esc(e.subject)}`)));
        if ((e.features || []).length) {
          content.push(paragraph([em('Areas touched: ' + e.features.join(', '))]));
        }
        if ((e.verifyOnScreen || []).length) {
          content.push(bulletList(e.verifyOnScreen.map((v) => [text(esc(v))])));
        }
      }
    }
    if ((data.qaPlan.smokeChecks || []).length) {
      content.push(heading(3, [text('Smoke checks')]));
      content.push(bulletList(data.qaPlan.smokeChecks.map((s) => [text(esc(s))])));
    }
  }

  if ((data.filesChanged || []).length) {
    content.push(heading(2, [text(`Files changed (${data.filesChanged.length})`)]));
    content.push(table(
      [text('Status'), text('Path'), text('+'), text('−'), text('Category')],
      data.filesChanged.map((f) => [
        text(esc(f.status)),
        inlineCode(esc(f.path)),
        text('+' + f.linesAdded),
        text('−' + f.linesRemoved),
        text(esc(f.category)),
      ])
    ));
  }

  content.push(rule());
  content.push(paragraph([em('Generated by Release Notes on ' + new Date().toISOString())]));

  return { version: 1, type: 'doc', content };
}
