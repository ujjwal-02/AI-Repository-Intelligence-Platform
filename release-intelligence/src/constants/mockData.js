import { fetchCBTagsForModules } from "../services/gcpApi";

export async function loadCBTagsForOrder(modKeys) {
  try {
    return await fetchCBTagsForModules(modKeys);
  } catch (err) {
    console.warn("GCP API unavailable:", err.message);
    return Object.fromEntries(modKeys.map(k => [k, []]));
  }
}