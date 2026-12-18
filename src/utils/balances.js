const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const FILE_PATH = path.join(DATA_DIR, "balances.json");
const STARTING_PHOTONS = 1000;
const CURRENCY_NAME = "Fótons";
const CURRENCY_EMOJI = "✨";
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

let cache = null;

function ensureLoaded() {
  if (cache) return cache;
  try {
    if (fs.existsSync(FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FILE_PATH, "utf8")) || {};
      // Migrate legacy flat numeric format `{ userId: 1000 }` cleanly
      cache = {};
      for (const [uid, val] of Object.entries(raw)) {
        if (typeof val === "number") {
          cache[uid] = { balance: Math.max(0, Math.floor(val)), lastDaily: 0 };
        } else if (val && typeof val === "object") {
          cache[uid] = {
            balance: Math.max(0, Math.floor(Number(val.balance) || 0)),
            lastDaily: Number(val.lastDaily) || 0,
          };
        }
      }
    } else {
      cache = {};
    }
  } catch {
    cache = {};
  }
  return cache;
}

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify(cache, null, 2), "utf8");
  } catch (err) {
    console.error("[balances] Erro ao salvar:", err.message);
  }
}

function ensureUser(userId) {
  const data = ensureLoaded();
  if (!data[userId]) {
    data[userId] = { balance: STARTING_PHOTONS, lastDaily: 0 };
    save();
  }
  return data[userId];
}

function getBalance(userId) {
  return ensureUser(userId).balance;
}

function addBalance(userId, delta) {
  const user = ensureUser(userId);
  user.balance = Math.max(0, Math.floor(user.balance + delta));
  save();
  return user.balance;
}

function claimDaily(userId) {
  const user = ensureUser(userId);
  const now = Date.now();
  const remaining = DAILY_COOLDOWN_MS - (now - user.lastDaily);
  if (remaining > 0) {
    return { ok: false, remainingMs: remaining, balance: user.balance };
  }
  const reward = 500 + Math.floor(Math.random() * 501); // 500 to 1000 Fótons
  user.balance += reward;
  user.lastDaily = now;
  save();
  return { ok: true, reward, balance: user.balance };
}

function getTopBalances(limit = 10) {
  const data = ensureLoaded();
  return Object.entries(data)
    .map(([userId, info]) => ({ userId, balance: info.balance || 0 }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, limit);
}

function formatPhotons(amount) {
  return `${Math.floor(Number(amount) || 0).toLocaleString("pt-BR")} ${CURRENCY_NAME}`;
}

module.exports = {
  getBalance,
  addBalance,
  claimDaily,
  getTopBalances,
  formatPhotons,
  STARTING_PHOTONS,
  CURRENCY_NAME,
  CURRENCY_EMOJI,
};
