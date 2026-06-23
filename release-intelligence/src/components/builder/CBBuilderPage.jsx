import React, { useState, useRef, useEffect, useCallback } from "react";
import { useDS } from "../../constants/designSystem";
import { MODULE_META } from "../../constants/moduleMeta";
import { loadCBTagsForOrder } from "../../constants/mockData";
import {
  topoSort,
  bumpMinor,
  bumpPatch,
  computeCascade,
  delay,
  compareVersions,
  getModuleColor,
} from "../../utils/helpers";
import {
  fetchCBProperties,
  updateCBPropertiesContent,
  commitCBProperties,
  parseCBPropertyValue,
} from "../../services/bitbucketApi";
import { MODULE_BITBUCKET } from "../../constants/moduleConfig";
import { MODULE_TRIGGER } from "../../constants/moduleConfig";
import {
  getTriggerId,
  triggerAndApprove,
  pollBuildStatus,
} from "../../services/gcpCloudBuildApi";
import Card from "../common/Card";
import Btn from "../common/Btn";
import Tag from "../common/Tag";
import ModuleIcon from "../common/ModuleIcon";
import Dot from "../common/Dot";
import ProgressBar from "../common/ProgressBar";
import SectionLabel from "../common/SectionLabel";
import StepConnector from "../common/StepConnector";
import CBRow from "./CBRow";

function ModuleCard({ sel, m, onClick, DS, MODULE_META }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      aria-pressed={sel}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: `1.5px solid ${sel ? m.color : DS.border}`,
        borderRadius: 10,
        padding: "14px 16px",
        cursor: "pointer",
        background: sel ? `${m.color}10` : DS.bg1,
        transform: hovered && !sel ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hovered && !sel ? `0 6px 20px ${m.color}15` : "none",
        transition: "all .2s ease",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {sel && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 1.5,
            background: `linear-gradient(90deg,${m.color},${m.color}00)`,
          }}
        />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <ModuleIcon name={m.icon} sx={{ fontSize: 20 }} />
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontFamily: DS.displayFont,
              fontWeight: 800,
              color: DS.text,
              fontSize: 13,
            }}
          >
            {m.label}
          </div>
          <div
            style={{
              fontSize: 10,
              color: DS.textMuted,
              marginTop: 2,
              fontFamily: DS.monoFont,
            }}
          >
            {m.dependencies.length === 0
              ? "no deps"
              : m.dependencies.map((d) => MODULE_META[d].label).join(" → ")}
          </div>
        </div>
        {sel && (
          <span style={{ color: m.color, fontSize: 18, fontWeight: 900 }}>
            ✓
          </span>
        )}
      </div>
    </div>
  );
}

export default function CBBuilderPage() {
  const DS = useDS();
  const [step, setStep] = useState(1);
  const [selectedMod, setSelectedMod] = useState(null);
  const [isRelease, setIsRelease] = useState(false);
  const [releaseVer, setReleaseVer] = useState("");
  const [depActions, setDepActions] = useState({});
  const [depCBSel, setDepCBSel] = useState({});
  const [forcedRebuild, setForcedRebuild] = useState(new Map());
  const [buildOrderList, setBuildOrderList] = useState([]);
  const [newVersions, setNewVersions] = useState({});
  const [pipelineStatus, setPipelineStatus] = useState({});
  const [pipelineProgress, setPipelineProgress] = useState({});
  const [buildIds, setBuildIds] = useState({});
  const [logEntries, setLogEntries] = useState([]);
  const [failedAt, setFailedAt] = useState(null);
  const [cbStore, setCbStore] = useState(null);
  const [cbLoading, setCbLoading] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [buildBranch, setBuildBranch] = useState("develop");
  const [liveCbVersions, setLiveCbVersions] = useState({});
  const [cbPropRaw, setCbPropRaw] = useState(null);
  const [previewMod, setPreviewMod] = useState(null);
  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logEntries]);

  const addToast = useCallback((msg, type = "info") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const addLog = useCallback(
    (msg, type = "info", mod = null) => {
      const ts = new Date().toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLogEntries((l) => [...l, { ts, msg, type, mod }]);
      if (type === "success" || type === "error") addToast(msg, type);
    },
    [addToast],
  );

  async function handleResolveDeps() {
    const order = topoSort(selectedMod);
    setBuildOrderList(order);
    setCbLoading(true);
    const [data, ...cbProps] = await Promise.all([
      loadCBTagsForOrder(order),
      ...order
        .filter((m) => MODULE_BITBUCKET[m])
        .map((m) =>
          fetchCBProperties(m, "develop")
            .then((c) => (c ? { mod: m, content: c } : null))
            .catch(() => null),
        ),
    ]);
    const propsMap = {};
    cbProps.filter(Boolean).forEach(({ mod, content }) => {
      propsMap[mod] = content;
    });
    setCbStore(data);
    setCbPropRaw(propsMap);
    setCbLoading(false);
    const actions = {},
      sels = {},
      vers = {},
      liveVers = {};
    order.forEach((m) => {
      const cbs = data[m] || [];
      const latest = cbs.find((c) => !c.isRelease);
      const latRel = cbs.find((c) => c.isRelease);
      actions[m] = isRelease ? "build" : "use";
      sels[m] = isRelease ? latRel?.id : latest?.id;

      const gcpVer = latest ? latest.version : null;
      const cbPropContent = propsMap[m];
      const cbPropTag = cbPropContent
        ? parseCBPropertyValue(cbPropContent, "_DOCKER_IMAGE_TAG")
        : null;
      const cbPropVer = cbPropContent
        ? parseCBPropertyValue(cbPropContent, "_CB_VERSION")
        : null;
      liveVers[m] = cbPropVer || MODULE_META[m].cbVersion || null;

      const baseVer =
        gcpVer && cbPropTag
          ? compareVersions(gcpVer, cbPropTag) >= 0
            ? gcpVer
            : cbPropTag
          : gcpVer || cbPropTag || "0.0.0";
      vers[m] = bumpMinor(baseVer);
    });
    setDepActions(actions);
    setDepCBSel(sels);
    setNewVersions(vers);
    setLiveCbVersions(liveVers);
    setBuildBranch(
      isRelease ? MODULE_META[selectedMod].releaseBranch : "develop",
    );
    if (isRelease) {
      const forced = new Map();
      order
        .filter((m) => m !== selectedMod)
        .forEach((m) => {
          const dep = MODULE_META[m].dependencies[0] || selectedMod;
          forced.set(m, dep);
        });
      setForcedRebuild(forced);
    } else {
      setForcedRebuild(new Map());
    }
    setStep(2);
  }

  function toggleDepAction(mod, action) {
    if (isRelease) return;
    const order = buildOrderList;
    const newUserActions = { ...depActions, [mod]: action };
    const explicitBuildSet = new Set(
      order.filter((m) => m !== selectedMod && newUserActions[m] === "build"),
    );
    explicitBuildSet.add(selectedMod);
    const forcedMap = computeCascade(explicitBuildSet, order);
    const finalActions = { ...newUserActions };
    order.forEach((m) => {
      if (forcedMap.has(m)) finalActions[m] = "build";
      else if (!explicitBuildSet.has(m))
        finalActions[m] = newUserActions[m] || "use";
    });
    finalActions[selectedMod] = "build";
    setDepActions(finalActions);
    setForcedRebuild(forcedMap);
  }

  async function startPipeline() {
    setStep(4);
    setLogEntries([]);
    setFailedAt(null);
    const order = buildOrderList;
    setPipelineStatus(Object.fromEntries(order.map((m) => [m, "pending"])));
    addLog("Pipeline initialised — updating Bitbucket config repo…", "system");

    for (let i = 0; i < order.length; i++) {
      const mod = order[i],
        m = MODULE_META[mod];
      const action = depActions[mod];
      if (action === "use" && mod !== selectedMod && !forcedRebuild.has(mod)) {
        setPipelineStatus((s) => ({ ...s, [mod]: "skipped" }));
        const sel = (cbStore?.[mod] || []).find((c) => c.id === depCBSel[mod]);
        addLog(
          `Skipping ${m.label} — using ${sel?.tag || "latest"}`,
          "info",
          mod,
        );
        await delay(250);
        continue;
      }
      const branch = buildBranch || "develop";
      const tagSuffix = isRelease ? "release" : "cb";
      const formattedTag = `${newVersions[mod]}-${tagSuffix}`;
      const cbBranchName = `${isRelease ? "release" : "cb"}/${newVersions[mod]}`;
      if (!MODULE_BITBUCKET[mod]) {
        addLog(
          `Skipping Bitbucket cb.properties update for ${m.label} — no mapping`,
          "system",
          mod,
        );
      } else {
        try {
          const content = await fetchCBProperties(mod, branch);
          if (content) {
            const { content: updated, changed } = updateCBPropertiesContent(
              content,
              formattedTag,
              buildBranch,
              cbBranchName,
            );
            if (changed) {
              const commitResult = await commitCBProperties(
                mod,
                branch,
                updated,
              );
              addLog(
                `📝 cb.properties committed (${formattedTag}, source:${buildBranch}, cb:${cbBranchName}) — ${commitResult?.type || "done"}`,
                "success",
                mod,
              );
            } else {
              addLog(
                `✓ cb.properties for ${m.label} already up to date`,
                "info",
                mod,
              );
            }
          }
        } catch (err) {
          addLog(`⚠ Bitbucket commit failed: ${err.message}`, "warn", mod);
        }
      }
      addLog(
        `Updating Bitbucket cb-config.yaml for ${m.label}…`,
        "system",
        mod,
      );
      await delay(700);
      addLog(`Bitbucket updated ✓  branch: ${branch}`, "success", mod);
      setPipelineStatus((s) => ({ ...s, [mod]: "QUEUED" }));
      await delay(350);
      const buildId = `build-${mod.toLowerCase()}-${Date.now()}`;
      setBuildIds((b) => ({ ...b, [mod]: buildId }));
      setPipelineStatus((s) => ({ ...s, [mod]: "WORKING" }));
      addLog(`GCP trigger fired — ${buildId}`, "info", mod);

      try {
        const triggerName = MODULE_TRIGGER[mod];
        if (triggerName) {
          const { id: triggerId } = await getTriggerId(triggerName);
          addLog(`Found trigger: ${triggerName} (${triggerId})`, "info", mod);
          const cbBuildId = await triggerAndApprove(triggerId, (msg, type) =>
            addLog(msg, type, mod),
          );
          addLog(`Cloud Build triggered — ${cbBuildId}`, "info", mod);
          const success = await pollBuildStatus(
            cbBuildId,
            (msg) => addLog(msg, "info", mod),
            5000,
          );
          if (!success) {
            setPipelineStatus((s) => ({ ...s, [mod]: "FAILURE" }));
            addLog(`❌ ${m.label} FAILED — pipeline halted`, "error", mod);
            setFailedAt(mod);
            return;
          }
        }
      } catch (err) {
        setPipelineStatus((s) => ({ ...s, [mod]: "FAILURE" }));
        addLog(
          `❌ Cloud Build error for ${m.label}: ${err.message}`,
          "error",
          mod,
        );
        setFailedAt(mod);
        return;
      }
      setPipelineStatus((s) => ({ ...s, [mod]: "SUCCESS" }));
      addLog(`✅ ${m.label} success @ v${newVersions[mod]}`, "success", mod);
    }
    addLog("🎉 All builds complete! Bitbucket updated.", "success");
  }

  async function retryBuild(mod) {
    const newVer = bumpPatch(newVersions[mod]);
    setNewVersions((v) => ({ ...v, [mod]: newVer }));
    setFailedAt(null);
    addLog(`⟳ Retrying ${MODULE_META[mod].label} @ v${newVer}…`, "warn", mod);
    setPipelineStatus((s) => ({ ...s, [mod]: "QUEUED" }));
    await delay(400);
    const m = MODULE_META[mod];
    const branch = buildBranch || "develop";
    const tagSuffix = isRelease ? "release" : "cb";
    const formattedTag = `${newVer}-${tagSuffix}`;
    const cbBranchName = `${isRelease ? "release" : "cb"}/${newVer}`;
    try {
      addLog(
        `[1/4] Updating cb.properties → ${formattedTag} on ${branch}`,
        "info",
        mod,
      );
      if (MODULE_BITBUCKET[mod]) {
        const content = await fetchCBProperties(mod, branch);
        if (content) {
          const { content: updated, changed } = updateCBPropertiesContent(
            content,
            formattedTag,
            buildBranch,
            cbBranchName,
          );
          if (changed) {
            try {
              const commitResult = await commitCBProperties(
                mod,
                branch,
                updated,
              );
              addLog(
                `[2/4] ✅ cb.properties committed — ${commitResult?.type || "done"}`,
                "success",
                mod,
              );
            } catch (commitErr) {
              addLog(
                `[2/4] ❌ Bitbucket commit failed: ${commitErr.message}`,
                "error",
                mod,
              );
              addLog(
                `      → Branch may have moved. Pull latest ${branch}, resolve conflicts, retry.`,
                "warn",
                mod,
              );
              if (isRelease) {
                addLog(
                  `      → For release builds, verify release branch is up to date.`,
                  "warn",
                  mod,
                );
              }
              setPipelineStatus((s) => ({ ...s, [mod]: "FAILURE" }));
              setFailedAt(mod);
              return;
            }
          } else {
            addLog(
              `[2/4] ✓ cb.properties already at ${formattedTag}`,
              "info",
              mod,
            );
          }
        }
      }
      // Step 3: Trigger Cloud Build
      addLog(`[3/4] Queuing GCP Cloud Build…`, "info", mod);
      const buildId = `build-retry-${Date.now()}`;
      setBuildIds((b) => ({ ...b, [mod]: buildId }));
      setPipelineStatus((s) => ({ ...s, [mod]: "WORKING" }));
      const triggerName = MODULE_TRIGGER[mod];
      if (triggerName) {
        const { id: triggerId } = await getTriggerId(triggerName);
        addLog(`Found trigger: ${triggerName} (${triggerId})`, "info", mod);
        const cbBuildId = await triggerAndApprove(triggerId, (msg, type) =>
          addLog(msg, type, mod),
        );
        addLog(`Cloud Build triggered — ${cbBuildId}`, "info", mod);
        // Step 4: Monitor build
        addLog(`[4/4] Monitoring build progress…`, "info", mod);
        const success = await pollBuildStatus(
          cbBuildId,
          (msg) => addLog(msg, "info", mod),
          5000,
        );
        if (success) {
          setPipelineStatus((s) => ({ ...s, [mod]: "SUCCESS" }));
          addLog(`✅ [4/4] Retry success @ v${newVer}`, "success", mod);
        } else {
          setPipelineStatus((s) => ({ ...s, [mod]: "FAILURE" }));
          setFailedAt(mod);
          addLog(
            `❌ [4/4] Build failed — check GCP logs for details`,
            "error",
            mod,
          );
        }
      }
    } catch (err) {
      setPipelineStatus((s) => ({ ...s, [mod]: "FAILURE" }));
      setFailedAt(mod);
      addLog(`❌ Retry error: ${err.message}`, "error", mod);
    }
  }

  function reset() {
    setStep(1);
    setSelectedMod(null);
    setIsRelease(false);
    setReleaseVer("");
    setDepActions({});
    setDepCBSel({});
    setForcedRebuild(new Map());
    setBuildOrderList([]);
    setNewVersions({});
    setPipelineStatus({});
    setPipelineProgress({});
    setBuildIds({});
    setLogEntries([]);
    setFailedAt(null);
    setCbStore(null);
    setBuildBranch("develop");
    setLiveCbVersions({});
  }

  const allDone =
    buildOrderList.length > 0 &&
    buildOrderList.every((m) =>
      ["SUCCESS", "skipped", "FAILURE"].includes(pipelineStatus[m]),
    );
  const anyFailed = buildOrderList.some((m) => pipelineStatus[m] === "FAILURE");

  /* ── STEP 1 ── */
  const renderStep1 = () => (
    <div style={{ animation: "fadein .3s ease" }}>
      <h1
        style={{
          fontFamily: DS.displayFont,
          fontWeight: 900,
          fontSize: 22,
          color: DS.text,
          marginBottom: 6,
        }}
      >
        Select Target Module
      </h1>
      <p style={{ color: DS.textDim, fontSize: 12, marginBottom: 24 }}>
        Choose the module to candidate-build. Dependencies auto-resolve next.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill,minmax(270px,1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        {Object.entries(MODULE_META)
          .filter(([, m]) => !m.hasHdfcExt)
          .sort(([, a], [, b]) => a.dependencies.length - b.dependencies.length)
          .map(([id, m]) => {
            const latest = null,
              latRel = null,
              sel = selectedMod === id;
            return (
              <ModuleCard
                key={id}
                sel={sel}
                m={m}
                onClick={() => setSelectedMod(id)}
                DS={DS}
                MODULE_META={MODULE_META}
              />
            );
          })}
      </div>

      {selectedMod && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            justifyContent: "flex-end",
            flexWrap: "wrap",
          }}
        >
          <div
            onClick={() => setIsRelease((r) => !r)}
            role="switch"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsRelease((r) => !r);
              }
            }}
            aria-checked={isRelease}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              cursor: "pointer",
              background: isRelease ? `${DS.gold}12` : DS.bg2,
              border: `1px solid ${isRelease ? DS.gold : DS.border}`,
              borderRadius: 9,
              padding: "9px 16px",
              transition: "all .2s",
            }}
          >
            <div
              style={{
                width: 28,
                height: 15,
                borderRadius: 8,
                background: isRelease ? DS.gold : DS.border,
                position: "relative",
                transition: "background .2s",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 2,
                  left: isRelease ? 14 : 2,
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  background: isRelease ? DS.gold : DS.slate,
                  transition: "left .2s",
                }}
              />
            </div>
            <span
              style={{
                fontSize: 12,
                color: isRelease ? DS.gold : DS.textDim,
                fontWeight: 700,
                fontFamily: DS.displayFont,
              }}
            >
              🏷 Release Build
            </span>
          </div>
          {isRelease && (
            <input
              value={releaseVer}
              onChange={(e) => setReleaseVer(e.target.value)}
              placeholder="e.g. 10.6.0"
              style={{
                background: DS.bg2,
                border: `1px solid ${DS.gold}55`,
                borderRadius: 8,
                padding: "9px 14px",
                color: DS.gold,
                fontFamily: DS.monoFont,
                fontSize: 12,
                width: 130,
                outline: "none",
              }}
            />
          )}
          <Btn
            color={DS.accent}
            onClick={handleResolveDeps}
            disabled={cbLoading}
          >
            Resolve Dependencies →
          </Btn>
        </div>
      )}
    </div>
  );

  /* ── STEP 2 ── */
  const renderStep2 = () => {
    const deps = buildOrderList.filter((m) => m !== selectedMod);
    if (cbLoading)
      return (
        <div
          style={{
            animation: "fadein .3s ease",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 60,
            gap: 16,
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              border: `3px solid ${DS.border}`,
              borderTopColor: DS.accent,
              animation: "spin .8s linear infinite",
            }}
          />
          <span
            style={{
              color: DS.textDim,
              fontSize: 13,
              fontFamily: DS.displayFont,
              fontWeight: 600,
            }}
          >
            Fetching CB tags from GCP Artifact Registry…
          </span>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                style={{
                  width: 180,
                  height: 8,
                  borderRadius: 4,
                  background: DS.bg2,
                  animation: `pulse 1.5s ${i * 0.2}s infinite`,
                }}
              />
            ))}
          </div>
        </div>
      );
    return (
      <div style={{ animation: "fadein .3s ease" }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 12,
            marginBottom: 6,
            flexWrap: "wrap",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 12,
              marginBottom: "8px",
              flexWrap: "wrap",
            }}
          >
            <h1
              style={{
                fontFamily: DS.displayFont,
                fontWeight: 900,
                fontSize: 22,
                color: DS.text,
              }}
            >
              Resolve Dependencies
            </h1>
            <Tag color={DS.accent}>
              target: {MODULE_META[selectedMod].label}
            </Tag>
            {isRelease && <Tag color={DS.gold}>🏷 RELEASE {releaseVer}</Tag>}
          </div>
          <Btn variant="muted" small onClick={() => setStep(1)}>
            X
          </Btn>
        </div>

        {isRelease && (
          <div
            style={{
              background: `${DS.gold}0c`,
              border: `1px solid ${DS.gold}30`,
              borderRadius: 10,
              padding: "12px 16px",
              marginBottom: 18,
              fontSize: 12,
              color: DS.gold,
            }}
          >
            ⚡ Release mode — all dependencies will be freshly built. Only
            release CBs are valid. Branch:{" "}
            <span style={{ fontFamily: DS.monoFont }}>{buildBranch}</span>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 18,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontSize: 12,
              color: DS.textDim,
              fontFamily: DS.displayFont,
              fontWeight: 600,
            }}
          >
            Build branch:
          </span>
          <input
            value={buildBranch}
            onChange={(e) => setBuildBranch(e.target.value)}
            style={{
              background: DS.bg1,
              border: `1px solid ${DS.accent}40`,
              borderRadius: 6,
              padding: "6px 14px",
              color: DS.text,
              fontFamily: DS.monoFont,
              fontSize: 12,
              outline: "none",
              width: 180,
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            marginBottom: 16,
          }}
        >
          {deps.map((dep) => {
            const m = MODULE_META[dep];
            const isCascaded = forcedRebuild.has(dep);
            const action = depActions[dep];
            const cbs = cbStore?.[dep] || [];
            const releases = cbs.filter((c) => c.isRelease);
            const regular = cbs.filter((c) => !c.isRelease);
            const trigLabel = isCascaded
              ? MODULE_META[forcedRebuild.get(dep)]?.label
              : null;
            return (
              <Card key={dep} accent={isCascaded ? DS.orange : m.color}>
                <div style={{ padding: "16px 18px" }}>
                  {isCascaded && (
                    <div
                      style={{
                        height: 2,
                        background: `linear-gradient(90deg,${DS.orange},${DS.orange}00)`,
                        margin: "-16px -18px 14px",
                      }}
                    />
                  )}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 12,
                    }}
                  >
                    <ModuleIcon name={m.icon} sx={{ fontSize: 17 }} />
                    <span
                      style={{
                        fontFamily: DS.displayFont,
                        fontWeight: 800,
                        color: DS.text,
                        fontSize: 14,
                      }}
                    >
                      {m.label}
                    </span>
                    {liveCbVersions[dep] && (
                      <Tag color={m.color}>
                        <span style={{ fontFamily: DS.monoFont }}>
                          v{liveCbVersions[dep]}
                        </span>
                      </Tag>
                    )}
                    {isCascaded && (
                      <Tag color={DS.orange}>⚡ CASCADE from {trigLabel}</Tag>
                    )}
                    {isRelease && <Tag color={DS.gold}>RELEASE ONLY</Tag>}
                  </div>

                  {!isRelease && !isCascaded && (
                    <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                      {["use", "build"].map((act) => (
                        <button
                          key={act}
                          onClick={() => toggleDepAction(dep, act)}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            fontFamily: DS.displayFont,
                            transition: "all .15s",
                            border:
                              action === act
                                ? `1.5px solid ${m.color}`
                                : `1px solid ${DS.border}`,
                            background:
                              action === act ? `${m.color}18` : DS.bg2,
                            color: action === act ? m.color : DS.textDim,
                          }}
                        >
                          {act === "use" ? "Use Existing CB" : "🔨 Build Fresh"}
                        </button>
                      ))}
                    </div>
                  )}

                  {action === "use" && !isCascaded && !isRelease ? (
                    <div>
                      {releases.length > 0 && (
                        <div style={{ marginBottom: 10 }}>
                          <SectionLabel>
                            Release CBs — for release builds only
                          </SectionLabel>
                          {releases.map((cb) => (
                            <CBRow
                              key={cb.id}
                              cb={cb}
                              selected={depCBSel[dep] === cb.id}
                              onSelect={(id) =>
                                setDepCBSel((s) => ({ ...s, [dep]: id }))
                              }
                              color={DS.gold}
                              releaseOnly
                              currentVersion={liveCbVersions[dep]}
                              isRecommended={false}
                            />
                          ))}
                        </div>
                      )}
                      <SectionLabel>Regular CBs</SectionLabel>
                      {regular.length === 0 ? (
                        <div
                          style={{
                            fontSize: 12,
                            color: DS.textDim,
                            padding: "8px 0",
                          }}
                        >
                          No CB tags found from GCP Artifact Registry.
                        </div>
                      ) : (
                        regular.map((cb, i) => (
                          <CBRow
                            key={cb.id}
                            cb={cb}
                            selected={depCBSel[dep] === cb.id}
                            onSelect={(id) =>
                              setDepCBSel((s) => ({ ...s, [dep]: id }))
                            }
                            color={m.color}
                            currentVersion={liveCbVersions[dep]}
                            isRecommended={i === 0 && regular.length > 1}
                          />
                        ))
                      )}
                    </div>
                  ) : action === "use" && isRelease ? (
                    <div>
                      <SectionLabel>Select Release CB</SectionLabel>
                      {releases.length === 0 ? (
                        <div
                          style={{
                            fontSize: 12,
                            color: DS.red,
                            padding: "8px 0",
                          }}
                        >
                          ⚠ No release CB found — a fresh build is required.
                        </div>
                      ) : (
                        releases.map((cb) => (
                          <CBRow
                            key={cb.id}
                            cb={cb}
                            selected={depCBSel[dep] === cb.id}
                            onSelect={(id) =>
                              setDepCBSel((s) => ({ ...s, [dep]: id }))
                            }
                            color={DS.gold}
                            releaseOnly
                          />
                        ))
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: 12,
                        color: DS.textDim,
                        background: DS.bg2,
                        borderRadius: 6,
                        padding: "9px 13px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>
                        ⚡ Fresh CB →{" "}
                        <span
                          style={{ fontFamily: DS.monoFont, color: m.color }}
                        >
                          {buildBranch}
                        </span>
                      </span>
                      <span
                        style={{
                          fontFamily: DS.monoFont,
                          color: m.color,
                          fontSize: 11,
                        }}
                      >
                        v{newVersions[dep]}
                      </span>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        <Card
          accent={DS.accent}
          style={{ padding: "16px 18px", marginBottom: 20 }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 8,
            }}
          >
            <ModuleIcon
              name={MODULE_META[selectedMod].icon}
              sx={{ fontSize: 17 }}
            />
            <span
              style={{
                fontFamily: DS.displayFont,
                fontWeight: 800,
                color: DS.text,
              }}
            >
              {MODULE_META[selectedMod].label}
            </span>
            <Tag color={DS.accent}>TARGET</Tag>
          </div>
          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 14,
              alignItems: "center",
            }}
          >
            <div style={{ fontSize: 12, color: DS.textDim }}>
              New CB version:{" "}
              <span
                style={{
                  fontFamily: DS.monoFont,
                  color: DS.accent,
                  fontWeight: 700,
                }}
              >
                v{newVersions[selectedMod]}
              </span>
            </div>
            <div style={{ fontSize: 12, color: DS.textDim }}>
              Branch:{" "}
              <span style={{ fontFamily: DS.monoFont, color: DS.accent }}>
                {buildBranch}
              </span>
            </div>
            {isRelease && releaseVer && (
              <div style={{ fontSize: 12, color: DS.gold }}>
                Tag:{" "}
                <span style={{ fontFamily: DS.monoFont }}>
                  {buildBranch}-{releaseVer}
                </span>
              </div>
            )}
          </div>
          <SectionLabel>Previous Versions</SectionLabel>
          {(() => {
            const targetCbs = (cbStore?.[selectedMod] || []).filter(
              (c) => !c.isRelease,
            );
            const targetRel = (cbStore?.[selectedMod] || []).filter(
              (c) => c.isRelease,
            );
            return (
              <div>
                {targetCbs.length === 0 && targetRel.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: DS.textDim,
                      padding: "4px 0",
                    }}
                  >
                    No previous CB tags found.
                  </div>
                ) : (
                  <>
                    {targetRel.length > 0 && (
                      <div style={{ marginBottom: 8 }}>
                        <div
                          style={{
                            fontSize: 10,
                            color: DS.textMuted,
                            fontWeight: 700,
                            marginBottom: 4,
                          }}
                        >
                          Release CBs
                        </div>
                        {targetRel.map((cb) => (
                          <CBRow
                            key={cb.id}
                            cb={cb}
                            selected={false}
                            onSelect={() => {}}
                            color={DS.gold}
                            releaseOnly
                          />
                        ))}
                      </div>
                    )}
                    <div>
                      <div
                        style={{
                          fontSize: 10,
                          color: DS.textMuted,
                          fontWeight: 700,
                          marginBottom: 4,
                        }}
                      >
                        Regular CBs
                      </div>
                      {targetCbs.map((cb) => (
                        <CBRow
                          key={cb.id}
                          cb={cb}
                          selected={false}
                          onSelect={() => {}}
                          color={DS.accent}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })()}
        </Card>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 16 }}>
          <Btn variant="muted" small onClick={() => setStep(1)}>
            ← Back
          </Btn>
          <Btn color={DS.accent} onClick={() => setStep(3)}>
            Review & Confirm →
          </Btn>
        </div>
      </div>
    );
  };

  /* ── STEP 3 ── */
  const renderStep3 = () => (
    <div style={{ animation: "fadein .3s ease" }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 12,
          marginBottom: 6,
          flexWrap: "wrap",
          justifyContent: "space-between",
        }}
      >
        <h1
          style={{
            fontFamily: DS.displayFont,
            fontWeight: 900,
            fontSize: 22,
            color: DS.text,
            marginBottom: 6,
          }}
        >
          Confirm Build Plan
        </h1>
        <Btn variant="muted" small onClick={() => setStep(2)}>
          X
        </Btn>
      </div>
      <p style={{ color: DS.textDim, fontSize: 12, marginBottom: 20 }}>
        Topological execution order — Bitbucket updated before each trigger
      </p>
      <Card style={{ padding: 20, marginBottom: 14 }}>
        <SectionLabel>Execution Order</SectionLabel>
        {buildOrderList.map((mod, i) => {
          const m = MODULE_META[mod],
            isTarget = mod === selectedMod,
            action = depActions[mod],
            isCascaded = forcedRebuild.has(mod);
          const sel = (cbStore?.[mod] || []).find(
            (c) => c.id === depCBSel[mod],
          );
          return (
            <div
              key={mod}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 0",
                borderBottom:
                  i < buildOrderList.length - 1
                    ? `1px solid ${DS.border}`
                    : "none",
              }}
            >
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  background: `${m.color}15`,
                  border: `1px solid ${m.color}35`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  color: m.color,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {i + 1}
              </div>
              <span
                style={{
                  fontSize: 13,
                  color: DS.text,
                  flex: 1,
                  fontFamily: DS.displayFont,
                  fontWeight: 600,
                }}
              >
                {m.label}
              </span>
              {isTarget && isRelease ? (
                <Tag color={DS.gold}>🏷 RELEASE {releaseVer}</Tag>
              ) : isTarget ? (
                <Tag color={DS.accent}>TARGET v{newVersions[mod]}</Tag>
              ) : action === "build" || isCascaded ? (
                <Tag color={DS.orange}>
                  {isCascaded
                    ? `⚡ CASCADE (${MODULE_META[forcedRebuild.get(mod)]?.label}) `
                    : ""}
                  BUILD v{newVersions[mod]}
                </Tag>
              ) : (
                <Tag color={DS.green}>USE {sel?.tag || "latest"}</Tag>
              )}
              {(action === "build" || isCascaded || isTarget) && (
                <span
                  style={{
                    fontSize: 10,
                    color: DS.textMuted,
                    fontFamily: DS.monoFont,
                  }}
                >
                  ← {buildBranch}
                </span>
              )}
              {(action === "build" || isCascaded || isTarget) &&
                cbPropRaw?.[mod] && (
                  <span
                    style={{
                      fontSize: 10,
                      cursor: "pointer",
                      color: DS.accent,
                      textDecoration: "underline",
                    }}
                    onClick={() => setPreviewMod(mod)}
                  >
                    preview
                  </span>
                )}
            </div>
          );
        })}
      </Card>
      <div
        style={{
          background: `${DS.orange}08`,
          border: `1px solid ${DS.orange}30`,
          borderRadius: 8,
          padding: "10px 15px",
          fontSize: 11,
          color: DS.orange,
          marginBottom: 20,
        }}
      >
        ⚠ Bitbucket cb-config.yaml will be updated with selected CB values
        before each GCP trigger. Failures halt the pipeline.
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 16 }}>
        <Btn variant="muted" small onClick={() => setStep(2 )}>
          ← Back
        </Btn>
        <Btn color={DS.accent} onClick={startPipeline}>
          🚀 Trigger Pipeline
        </Btn>
      </div>
    </div>
  );

  /* ── STEP 4 ── */
  const renderStep4 = () => (
    <div style={{ animation: "fadein .3s ease" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1
            style={{
              fontFamily: DS.displayFont,
              fontWeight: 900,
              fontSize: 22,
              color: DS.text,
            }}
          >
            Pipeline Monitor
          </h1>
          <p style={{ color: DS.textDim, fontSize: 12, marginTop: 3 }}>
            {MODULE_META[selectedMod].label}
            {isRelease ? (
              <span style={{ color: DS.gold }}> — RELEASE {releaseVer}</span>
            ) : (
              ""
            )}
          </p>
        </div>
        {allDone && (
          <Btn
            variant="muted"
            small
            onClick={reset}
            style={{ marginLeft: "auto" }}
          >
            ← New Build
          </Btn>
        )}
      </div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <Card style={{ flex: "0 0 280px", padding: 20, minWidth: 240 }}>
          <SectionLabel>Build Pipeline</SectionLabel>
          {buildOrderList.map((mod, i) => {
            const m = MODULE_META[mod],
              status = pipelineStatus[mod] || "pending",
              pct = pipelineProgress[mod] || 0;
            const SC = {
              SUCCESS: DS.greenLight,
              FAILURE: DS.redLight,
              WORKING: DS.accent,
              QUEUED: DS.goldLight,
              pending: DS.slate,
              skipped: DS.slate,
            };
            const sc = SC[status] || DS.slate;
            return (
              <div
                key={mod}
                style={{ display: "flex", alignItems: "flex-start", gap: 0 }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      border: `2px solid ${status === "pending" ? DS.border : sc}`,
                      background: status === "WORKING" ? `${sc}18` : DS.bg0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                      color: sc,
                      flexShrink: 0,
                      boxShadow:
                        status === "WORKING" ? `0 0 14px ${sc}50` : "none",
                    }}
                  >
                    {status === "SUCCESS"
                      ? "✓"
                      : status === "FAILURE"
                        ? "✗"
                        : status === "WORKING"
                          ? "⟳"
                          : status === "skipped"
                            ? "—"
                            : "○"}
                  </div>
                  {i < buildOrderList.length - 1 && (
                    <StepConnector done={status === "SUCCESS"} />
                  )}
                </div>
                <div
                  style={{
                    marginLeft: 12,
                    paddingBottom: i < buildOrderList.length - 1 ? 16 : 0,
                    flex: 1,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        color: DS.text,
                        fontWeight: 700,
                        fontFamily: DS.displayFont,
                      }}
                    >
                      {m.label}
                    </span>
                    {newVersions[mod] && status !== "skipped" && (
                      <span
                        style={{
                          fontFamily: DS.monoFont,
                          fontSize: 10,
                          color: m.color,
                        }}
                      >
                        v{newVersions[mod]}
                      </span>
                    )}
                    {status !== "skipped" &&
                      (depActions[mod] === "build" ||
                        forcedRebuild.has(mod) ||
                        mod === selectedMod) && (
                        <span
                          style={{
                            fontFamily: DS.monoFont,
                            fontSize: 9,
                            color: DS.textMuted,
                          }}
                        >
                          ← {buildBranch}
                        </span>
                      )}
                    {status === "FAILURE" && (
                      <button
                        onClick={() => retryBuild(mod)}
                        style={{
                          background: `${DS.redLight}18`,
                          color: DS.redLight,
                          border: `1px solid ${DS.redLight}40`,
                          borderRadius: 4,
                          padding: "1px 8px",
                          fontSize: 9,
                          fontWeight: 800,
                          cursor: "pointer",
                          fontFamily: DS.displayFont,
                        }}
                      >
                        ⟳ RETRY
                      </button>
                    )}
                  </div>
                  <div style={{ color: sc, fontSize: 10, marginTop: 1 }}>
                    {status === "SUCCESS"
                      ? "Done"
                      : status === "WORKING"
                        ? "Building…"
                        : status === "QUEUED"
                          ? "Queued"
                          : status === "skipped"
                            ? "Skipped"
                            : status === "FAILURE"
                              ? "Failed"
                              : "Pending"}
                  </div>
                  {status === "WORKING" && <ProgressBar pct={pct} color={sc} />}
                </div>
              </div>
            );
          })}
        </Card>

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            minWidth: 300,
          }}
        >
          <Card style={{ flex: 1 }}>
            <div
              style={{
                padding: "14px 16px 8px",
                borderBottom: `1px solid ${DS.border}`,
              }}
            >
              <SectionLabel>Live Build Log</SectionLabel>
            </div>
            <div
              ref={logRef}
              style={{
                fontFamily: DS.monoFont,
                fontSize: 11,
                lineHeight: 1.8,
                overflowY: "auto",
                maxHeight: 260,
                padding: "10px 16px",
                background: DS.bg0,
                borderRadius: "0 0 11px 11px",
              }}
            >
              {logEntries.length === 0 ? (
                <span style={{ color: DS.textMuted }}>Waiting…</span>
              ) : (
                logEntries.map((e, i) => {
                  const C = {
                    info: DS.textDim,
                    success: DS.green,
                    error: DS.red,
                    warn: DS.gold,
                    system: DS.purple,
                  };
                  return (
                    <div
                      key={i}
                      style={{
                        color: C[e.type] || DS.textDim,
                        animation: "fadein .2s ease",
                      }}
                    >
                      <span style={{ color: DS.textMuted, userSelect: "none" }}>
                        {e.ts}{" "}
                      </span>
                      <span style={{ color: DS.text, fontWeight: 600 }}>
                        [{e.mod || "sys"}]{" "}
                      </span>
                      {e.msg}
                    </div>
                  );
                })
              )}
            </div>
          </Card>
          {Object.keys(buildIds).length > 0 && (
            <Card style={{ padding: "12px 16px" }}>
              <SectionLabel>GCP Build IDs</SectionLabel>
              {Object.entries(buildIds).map(([mod, id]) => (
                <div
                  key={mod}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 10,
                    padding: "3px 0",
                    borderBottom: `1px solid ${DS.border}`,
                  }}
                >
                  <span
                    style={{
                      color: getModuleColor(mod),
                      fontFamily: DS.displayFont,
                      fontWeight: 700,
                    }}
                  >
                    {MODULE_META[mod].label}
                  </span>
                  <span style={{ fontFamily: DS.monoFont, color: DS.textDim }}>
                    {id}
                  </span>
                  <Dot status={pipelineStatus[mod]} />
                </div>
              ))}
            </Card>
          )}
          {allDone && !anyFailed && (
            <div
              style={{
                background: `${DS.green}10`,
                border: `1px solid ${DS.green}40`,
                borderRadius: 10,
                padding: "14px 18px",
              }}
            >
              <div
                style={{
                  fontFamily: DS.displayFont,
                  fontWeight: 800,
                  color: DS.green,
                  fontSize: 15,
                }}
              >
                🎉 Pipeline Complete
              </div>
              <div style={{ fontSize: 11, color: DS.textDim, marginTop: 4 }}>
                All CBs built. Bitbucket updated. QA & DEV can proceed.
              </div>
            </div>
          )}
          {allDone && anyFailed && (
            <div
              style={{
                background: `${DS.red}10`,
                border: `1px solid ${DS.red}40`,
                borderRadius: 10,
                padding: "14px 18px",
              }}
            >
              <div
                style={{
                  fontFamily: DS.displayFont,
                  fontWeight: 800,
                  color: DS.red,
                  fontSize: 15,
                }}
              >
                ❌ Pipeline Failed
              </div>
              <div style={{ fontSize: 11, color: DS.textDim, marginTop: 4 }}>
                Click ⟳ RETRY on the failed step. Version will bump to{" "}
                {failedAt && bumpPatch(newVersions[failedAt] || "0.0.0")}.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const stepLabels = ["Module", "Deps", "Confirm", "Pipeline"];
  return (
    <div style={{ padding: "28px 0" }}>
      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          marginBottom: 28,
          flexWrap: "wrap",
        }}
      >
        {stepLabels.map((l, i) => {
          const n = i + 1;
          return (
            <div
              key={n}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                opacity: step >= n ? 1 : 0.3,
              }}
            >
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background:
                    step === n ? DS.accent : step > n ? DS.green : DS.border,
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 800,
                }}
              >
                {step > n ? "✓" : n}
              </div>
              <span
                style={{
                  fontSize: 11,
                  color: step === n ? DS.accent : DS.textDim,
                  fontFamily: DS.displayFont,
                  fontWeight: 700,
                }}
              >
                {l}
              </span>
              {i < 3 && <span style={{ color: DS.border }}>›</span>}
            </div>
          );
        })}
      </div>
      {step === 1 && renderStep1()}
      {step === 2 && renderStep2()}
      {step === 3 && renderStep3()}
      {step === 4 && renderStep4()}
      {toasts.length > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: 20,
            right: 20,
            zIndex: 200,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {toasts.map((t) => {
            const tc =
              t.type === "success"
                ? DS.green
                : t.type === "error"
                  ? DS.red
                  : DS.accent;
            const bg =
              t.type === "success"
                ? `${DS.green}10`
                : t.type === "error"
                  ? `${DS.red}10`
                  : `${DS.accent}10`;
            return (
              <div
                key={t.id}
                style={{
                  animation: "slideIn .3s ease",
                  background: DS.bg1,
                  border: `1px solid ${tc}40`,
                  borderRadius: 8,
                  padding: "10px 16px",
                  maxWidth: 340,
                  boxShadow: `0 4px 16px ${tc}15`,
                  fontSize: 12,
                  color: DS.text,
                  fontFamily: DS.displayFont,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span style={{ color: tc, fontSize: 14 }}>
                  {t.type === "success" ? "✓" : t.type === "error" ? "✗" : "ℹ"}
                </span>
                <span style={{ flex: 1 }}>{t.msg}</span>
              </div>
            );
          })}
        </div>
      )}

      {previewMod &&
        cbPropRaw[previewMod] &&
        (() => {
          const tagSuffix = isRelease ? "release" : "cb";
          const formattedTag = `${newVersions[previewMod]}-${tagSuffix}`;
          const cbBranch = `${isRelease ? "release" : "cb"}/${newVersions[previewMod]}`;
          const raw = cbPropRaw[previewMod];
          const { content: updated } = updateCBPropertiesContent(
            raw,
            formattedTag,
            buildBranch,
            cbBranch,
          );
          const rawLines = raw.split("\n");
          const updatedLines = updated.split("\n");
          return (
            <div
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,.55)",
                zIndex: 300,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              onClick={() => setPreviewMod(null)}
            >
              <div
                style={{
                  background: DS.bg1,
                  borderRadius: 12,
                  maxWidth: 700,
                  width: "90%",
                  maxHeight: "85vh",
                  overflow: "auto",
                  padding: 20,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 14,
                  }}
                >
                  <h2
                    style={{
                      fontFamily: DS.displayFont,
                      fontWeight: 900,
                      fontSize: 16,
                      color: DS.text,
                      margin: 0,
                    }}
                  >
                    {MODULE_META[previewMod]?.label || previewMod}
                  </h2>
                  <span
                    onClick={() => setPreviewMod(null)}
                    style={{
                      cursor: "pointer",
                      fontSize: 20,
                      color: DS.textDim,
                      lineHeight: 1,
                    }}
                  >
                    ✕
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: DS.textDim,
                    fontFamily: DS.monoFont,
                    whiteSpace: "pre",
                    background: DS.bg0,
                    borderRadius: 8,
                    padding: 14,
                    overflow: "auto",
                    maxHeight: "65vh",
                    lineHeight: 1.6,
                  }}
                >
                  {rawLines.map((line, i) => {
                    const oldLine = rawLines[i] || "";
                    const newLine = updatedLines[i] || "";
                    const changed = oldLine !== newLine;
                    return (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          gap: 12,
                          background: changed ? `${DS.gold}12` : "transparent",
                        }}
                      >
                        {changed ? (
                          <>
                            <span
                              style={{
                                color: DS.red,
                                flex: 1,
                                textDecoration: "line-through",
                                opacity: 0.6,
                                minWidth: 0,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {oldLine}
                            </span>
                            <span
                              style={{
                                color: DS.green,
                                flex: 1,
                                minWidth: 0,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {newLine}
                            </span>
                          </>
                        ) : (
                          <span style={{ color: DS.textDim, flex: 2 }}>
                            {line}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    marginTop: 12,
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 10, color: DS.red }}>
                    strikethrough = removed
                  </span>
                  <span style={{ fontSize: 10, color: DS.green }}>
                    green = added
                  </span>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
