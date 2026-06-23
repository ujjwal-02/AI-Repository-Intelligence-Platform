import config from "./module-config.json";

const PALETTE = [
  "#2563EB", "#7C3AED", "#059669", "#D97706", "#DC2626",
  "#0891B2", "#4F46E5", "#B45309", "#0D9488", "#9333EA",
  "#16A34A", "#EA580C", "#1D4ED8", "#BE185D", "#0E7490", "#C2410C",
];

function hashColor(key) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = key.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

const enriched = {};
for (const [key, mod] of Object.entries(config)) {
  enriched[key] = { ...mod, color: hashColor(key) };
}

export const MODULE_META = enriched;