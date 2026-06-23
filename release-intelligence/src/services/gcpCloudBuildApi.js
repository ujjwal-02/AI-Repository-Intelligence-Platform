import { MODULE_TRIGGER } from "../constants/moduleConfig";

const PROJECT = "platform-400001";
const CLOUD_BUILD_BASE = `https://cloudbuild.googleapis.com/v1/projects/${PROJECT}`;

async function gcpFetch(url, method = "GET", requestBody = null) {
  const res = await fetch("/api/gcp/proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, method, requestBody }),
  });
  if (!res.ok) throw new Error(`Cloud Build proxy error: ${res.status}`);
  return res.json();
}

export async function getTriggerId(triggerName) {
  const url = `${CLOUD_BUILD_BASE}/triggers`;
  const body = await gcpFetch(url);
  const trigger = (body.triggers || []).find(t => t.name === triggerName);
  if (!trigger) throw new Error(`Trigger "${triggerName}" not found`);
  const id = trigger.id || trigger.resourceName?.split("/").pop();
  return { id, resourceName: trigger.resourceName };
}

export async function runTrigger(triggerId) {
  const url = `${CLOUD_BUILD_BASE}/triggers/${triggerId}:run`;
  const body = await gcpFetch(url, "POST", {});
  const buildId = body.name?.split("/").pop() || body.id || body.metadata?.build?.id;
  return buildId;
}

export async function getLatestBuildForTrigger(triggerId) {
  const url = `${CLOUD_BUILD_BASE}/builds?filter=${encodeURIComponent(`trigger_id="${triggerId}"`)}&pageSize=1`;
  const body = await gcpFetch(url);
  const builds = body.builds || [];
  if (builds.length === 0) throw new Error(`No builds found for trigger ${triggerId}`);
  return builds[0].id;
}

export async function triggerAndApprove(triggerId, onLog) {
  await runTrigger(triggerId);
  onLog?.("Trigger fired — fetching latest build...", "info");
  await new Promise(r => setTimeout(r, 3000));
  const buildId = await getLatestBuildForTrigger(triggerId);
  onLog?.(`Latest build ID: ${buildId}`, "info");
  try {
    await approveBuild(buildId);
    onLog?.("Build approved successfully", "success");
  } catch (err) {
    onLog?.(`⚠ Approval call failed (build may still run): ${err.message}`, "warn");
  }
  return buildId;
}

export async function getBuildStatus(buildId) {
  const url = `${CLOUD_BUILD_BASE}/builds/${buildId}`;
  const body = await gcpFetch(url);
  return {
    status: body.status,
    logUrl: body.logUrl,
    finishTime: body.finishTime,
    createTime: body.createTime,
  };
}

export async function approveBuild(buildId) {
  const url = `${CLOUD_BUILD_BASE}/builds/${buildId}:approve`;
  const body = await gcpFetch(url, "POST", {
    approvalResult: { decision: "APPROVED" },
  });
  return body;
}

export async function pollBuildStatus(buildId, onLog, intervalMs = 5000) {
  const terminal = ["SUCCESS", "FAILURE", "TIMEOUT", "CANCELLED", "EXPIRED"];
  let attempts = 0;
  const maxAttempts = 120;

  while (attempts < maxAttempts) {
    const status = await getBuildStatus(buildId);
    onLog?.(`Cloud Build ${status.status}${status.finishTime ? " — finished" : ""}`, "info");
    if (terminal.includes(status.status)) {
      return status.status === "SUCCESS";
    }
    await new Promise(r => setTimeout(r, intervalMs));
    attempts++;
  }
  throw new Error("Build polling timed out");
}
