import { delay } from "./helpers";
import { MODULE_META } from "../constants/moduleMeta";

export async function simulateBuild(mod, buildId, addLog, setPipelineProgress) {
  addLog(`Starting build process for ${MODULE_META[mod].label}...`, "info", mod);
  await delay(500);
  setPipelineProgress(p => ({ ...p, [mod]: 15 }));
  addLog(`Bitbucket repo checked out. Head commit: a1b2c3d`, "info", mod);
  await delay(600);
  setPipelineProgress(p => ({ ...p, [mod]: 40 }));
  addLog(`Running validation: NPM/Maven build & test execution...`, "info", mod);
  
  // Simulate a failure for the BFS module to show the error and retry logic.
  const shouldFail = mod === "BFS" && !buildId.includes("retry");
  if (shouldFail) {
    await delay(700);
    setPipelineProgress(p => ({ ...p, [mod]: 60 }));
    addLog(`Test failure: SettlementCalculatorTest.java:189 - expected 200.00 but got 199.98`, "error", mod);
    await delay(500);
    return true; // returns true for failure
  }
  
  await delay(700);
  setPipelineProgress(p => ({ ...p, [mod]: 75 }));
  addLog(`Unit tests passed successfully. Bundling code...`, "success", mod);
  await delay(500);
  setPipelineProgress(p => ({ ...p, [mod]: 90 }));
  addLog(`Pushing candidate build image to GCP Artifact Registry...`, "info", mod);
  await delay(500);
  setPipelineProgress(p => ({ ...p, [mod]: 100 }));
  return false; // returns false for success
}
