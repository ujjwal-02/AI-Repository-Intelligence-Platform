import { MODULE_META } from "../constants/moduleMeta";

export const delay = ms => new Promise(r => setTimeout(r, ms));

export function topoSort(mod) {
  const visited = new Set(), order = [];
  function visit(m) {
    if (visited.has(m)) return;
    (MODULE_META[m]?.dependencies || []).forEach(visit);
    visited.add(m); order.push(m);
  }
  visit(mod); return order;
}

export function getAllDepsOf(mod, seen = new Set()) {
  if (seen.has(mod)) return seen;
  seen.add(mod);
  (MODULE_META[mod]?.dependencies || []).forEach(d => getAllDepsOf(d, seen));
  return seen;
}

export function computeCascade(buildSet, allMods) {
  const forced = new Map();
  let changed = true;
  while (changed) {
    changed = false;
    allMods.forEach(m => {
      if (buildSet.has(m) || forced.has(m)) return;
      const dep = (MODULE_META[m]?.dependencies || []).find(d => buildSet.has(d) || forced.has(d));
      if (dep) { forced.set(m, dep); changed = true; }
    });
  }
  return forced;
}

export const bumpMinor = v => { const [a,b] = v.split(".").map(Number); return `${a}.${b+1}.0`; };
export const bumpPatch = v => { const [a,b,c] = v.split(".").map(Number); return `${a}.${b}.${c+1}`; };
export const compareVersions = (a, b) => {
  const pa = (a || "").replace(/^v/, "").split(".").map(Number);
  const pb = (b || "").replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const an = pa[i] || 0, bn = pb[i] || 0;
    if (an !== bn) return an - bn;
  }
  return 0;
};

export const parseJiraTickets = msg => [...(msg.match(/[A-Z]+-\d+/g)||[])];

export function getModuleColor(key) {
  return MODULE_META[key]?.color || "#6B7280";
}
