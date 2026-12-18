const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const FILE_PATH = path.join(DATA_DIR, "config.json");

let cache = null;

function ensureLoaded() {
  if (cache) return cache;
  try {
    if (fs.existsSync(FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FILE_PATH, "utf8")) || {};
      cache = {
        maintenanceGuilds: Array.isArray(raw.maintenanceGuilds) ? raw.maintenanceGuilds : [],
        statusText: typeof raw.statusText === "string" ? raw.statusText : null,
      };
    } else {
      cache = { maintenanceGuilds: [], statusText: null };
    }
  } catch {
    cache = { maintenanceGuilds: [], statusText: null };
  }
  return cache;
}

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify(cache, null, 2), "utf8");
  } catch (err) {
    console.error("[config] Erro ao salvar:", err.message);
  }
}

function getOwnerIds() {
  return (process.env.OWNER_IDS || process.env.OWNER_ID || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isOwner(userId) {
  const owners = getOwnerIds();
  return owners.length > 0 && owners.includes(userId);
}

function isMaintenance(guildId) {
  if (!guildId) return false;
  return ensureLoaded().maintenanceGuilds.includes(guildId);
}

function setMaintenance(guildId, enabled) {
  const cfg = ensureLoaded();
  const set = new Set(cfg.maintenanceGuilds);
  if (enabled) set.add(guildId);
  else set.delete(guildId);
  cfg.maintenanceGuilds = Array.from(set);
  save();
  return enabled;
}

function getMaintenanceGuilds() {
  return [...ensureLoaded().maintenanceGuilds];
}

function getStatusText() {
  return ensureLoaded().statusText;
}

function setStatusText(text) {
  const cfg = ensureLoaded();
  cfg.statusText = text ? String(text).slice(0, 128) : null;
  save();
  return cfg.statusText;
}

module.exports = {
  getOwnerIds,
  isOwner,
  isMaintenance,
  setMaintenance,
  getMaintenanceGuilds,
  getStatusText,
  setStatusText,
};
