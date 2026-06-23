import config from "./module-config.json";

const MODULE_BITBUCKET = {};
const MODULE_TRIGGER = {};
const MODULE_PACKAGES = {};

for (const [key, mod] of Object.entries(config)) {
  MODULE_BITBUCKET[key] = mod.bitbucket;
  MODULE_TRIGGER[key] = mod.trigger;
  MODULE_PACKAGES[key] = mod.packages;
}

export { MODULE_BITBUCKET, MODULE_TRIGGER, MODULE_PACKAGES };
