import { MODULE_PACKAGES } from "../constants/moduleConfig";

const PROJECT = "platform-400001";
const LOCATION = "asia";

const REPOS = {
  docker: `https://artifactregistry.googleapis.com/v1/projects/${PROJECT}/locations/${LOCATION}/repositories/docker-registry-cb`,
  npm: `https://artifactregistry.googleapis.com/v1/projects/${PROJECT}/locations/${LOCATION}/repositories/npm-repo`,
};

const MAX_TAGS = 10;

async function gcpFetch(url, method = "GET", requestBody = null) {
  const res = await fetch("/api/gcp/proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, method, requestBody }),
  });
  if (!res.ok) throw new Error(`Proxy error: ${res.status}`);
  return res.json();
}

async function paginatedFetch(baseUrl, key, pageSize = 200) {
  let items = [];
  let pageToken = "";
  const separator = baseUrl.includes("?") ? "&" : "?";
  while (true) {
    const url = pageToken
      ? `${baseUrl}${separator}pageSize=${pageSize}&pageToken=${encodeURIComponent(pageToken)}`
      : `${baseUrl}${separator}pageSize=${pageSize}`;
    const body = await gcpFetch(url);
    items = items.concat(body[key] || []);
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return items;
}

async function fetchTagsForPkg(repoKey, pkg) {
  const base = REPOS[repoKey];

  const [tags, versions] = await Promise.all([
    paginatedFetch(`${base}/packages/${pkg}/tags`, "tags"),
    paginatedFetch(`${base}/packages/${pkg}/versions?orderBy=${encodeURIComponent("create_time desc")}`, "versions"),
  ]);

  const versionMap = {};
  versions.forEach(v => {
    const vId = v.name.split("/").pop();
    versionMap[vId] = v.createTime || v.updateTime || "";
  });

  return tags.map(t => {
    const tagName = t.name.split("/").pop();
    const version = tagName.replace(/-rc.*$/, "");
    const vId = t.version?.split("/").pop() || "";
    return {
      id: `${pkg}-${tagName}`,
      tag: tagName,
      version,
      ts: versionMap[vId] || t.version?.split("/").pop() || tagName,
      status: "SUCCESS",
      commit: "",
      isRelease: /release/i.test(tagName),
    };
  });
}

export async function fetchCBTagsForModule(modKey) {
  const cfg = MODULE_PACKAGES[modKey];
  if (!cfg || !cfg.package) return [];

  const tags = await fetchTagsForPkg(cfg.repo, cfg.package);
  tags.sort((a, b) => new Date(b.ts) - new Date(a.ts));
  return tags.slice(0, MAX_TAGS);
}

export async function fetchCBTagsForModules(modKeys) {
  const entries = await Promise.all(modKeys.map(async k => [k, await fetchCBTagsForModule(k)]));
  return Object.fromEntries(entries);
}