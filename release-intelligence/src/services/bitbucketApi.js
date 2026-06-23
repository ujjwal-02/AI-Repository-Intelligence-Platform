import { MODULE_BITBUCKET } from "../constants/moduleConfig";

const BITBUCKET_BASE = "https://api.bitbucket.org/2.0/repositories/fyndna-engineering";

async function rawFetch(url) {
  const proxyPath = `/api/bitbucket/raw${url.replace(BITBUCKET_BASE, "")}`;
  const res = await fetch(proxyPath);
  if (!res.ok) throw new Error(`Bitbucket error: ${res.status}`);
  return res.text();
}

export async function fetchCBProperties(modKey, branch = "develop") {
  const cfg = MODULE_BITBUCKET[modKey];
  if (!cfg) return null;
  const url = `${BITBUCKET_BASE}/${cfg.repo}/src/${branch}/${cfg.path}`;
  return rawFetch(url);
}

const TAG_KEYS = [
  "_DOCKER_IMAGE_TAG",
  "_CB_VERSION",
  "_HELM_CHART_VERSION",
  "_CB_BRANCH_NAME",
  "_SOURCE_BRANCH",
  "_SOURCE_BRANCH_NAME",
];

const BRANCH_KEYS = ["_SOURCE_BRANCH", "_SOURCE_BRANCH_NAME", "_CB_BRANCH_NAME"];

export function updateCBPropertiesContent(content, newTag, sourceBranch, cbBranchName) {
  const lines = content.split("\n");
  const existingKeys = new Set();
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("#") || !t.includes("=")) continue;
    const key = t.slice(0, t.indexOf("=")).trim();
    existingKeys.add(key);
  }
  let changed = false;
  const updated = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith("#") || trimmed === "" || !trimmed.includes("=")) return line;
    const eqIdx = trimmed.indexOf("=");
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^'|'$/g, "");
    if (!TAG_KEYS.includes(key)) return line;
    const isBranchKey = BRANCH_KEYS.includes(key);
    if (isBranchKey && !existingKeys.has(key)) return line;
    const newVal = key === "_SOURCE_BRANCH" || key === "_SOURCE_BRANCH_NAME" ? sourceBranch
      : key === "_CB_BRANCH_NAME" ? cbBranchName
      : newTag;
    if (val !== newVal) {
      changed = true;
      const quote = trimmed.includes("'") ? "'" : "";
      return `${key}=${quote}${newVal}${quote}`;
    }
    return line;
  });
  return { content: updated.join("\n"), changed };
}

export function parseCBPropertyValue(content, key) {
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (trimmed.slice(0, eqIdx).trim() === key) {
      return trimmed.slice(eqIdx + 1).trim().replace(/^'|'$/g, "");
    }
  }
  return null;
}

export async function commitCBProperties(modKey, branch, updatedContent) {
  const cfg = MODULE_BITBUCKET[modKey];
  if (!cfg) throw new Error(`No Bitbucket config for ${modKey}`);

  const res = await fetch("/api/bitbucket/commit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      repo: cfg.repo,
      branch,
      message: "update the cb.properties via cbbuilder",
      files: { [cfg.path]: updatedContent },
    }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error?.message || JSON.stringify(result));
  return result;
}