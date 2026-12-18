const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const FILE_PATH = path.join(DATA_DIR, "balances.json");
const STARTING_PHOTONS = 1000;
const CURRENCY_NAME = "Fótons";
const CURRENCY_EMOJI = "✨";
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

let cache = null;

function normalizeEntry(val) {
  if (typeof val === "number") {
    return { balance: Math.max(0, Math.floor(val)), lastDaily: 0, xp: 0, wins: 0, losses: 0, games: 0 };
  }
  const obj = val && typeof val === "object" ? val : {};
  return {
    balance: Math.max(0, Math.floor(Number(obj.balance) || 0)),
    lastDaily: Number(obj.lastDaily) || 0,
    xp: Math.max(0, Math.floor(Number(obj.xp) || 0)),
    wins: Math.max(0, Math.floor(Number(obj.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(obj.losses) || 0)),
    games: Math.max(0, Math.floor(Number(obj.games) || 0)),
  };
}

function ensureLoaded() {
  if (cache) return cache;
  try {
    if (fs.existsSync(FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FILE_PATH, "utf8")) || {};
      cache = {};
      for (const [uid, val] of Object.entries(raw)) {
        cache[uid] = normalizeEntry(val);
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
    data[userId] = normalizeEntry({ balance: STARTING_PHOTONS });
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

function setBalance(userId, amount) {
  const user = ensureUser(userId);
  user.balance = Math.max(0, Math.floor(Number(amount) || 0));
  save();
  return user.balance;
}

function giveAllBalance(amount) {
  const data = ensureLoaded();
  const safe = Math.max(1, Math.floor(Number(amount) || 0));
  const ids = Object.keys(data);
  for (const uid of ids) {
    data[uid].balance += safe;
  }
  if (ids.length > 0) save();
  return ids.length;
}

function recordGame(userId, won, xpGain = null) {
  const user = ensureUser(userId);
  user.games += 1;
  if (won === true) user.wins += 1;
  else if (won === false) user.losses += 1;
  const xp = xpGain !== null ? xpGain : won === true ? 25 : 10;
  user.xp += Math.max(0, Math.floor(xp));
  save();
  return user;
}

function getLevelInfo(xp) {
  const totalXp = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  let remaining = totalXp;
  let needed = 100;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = 100 + (level - 1) * 50;
  }
  const progressPct = needed > 0 ? Math.min(100, Math.round((remaining / needed) * 100)) : 0;
  return { level, currentXp: remaining, neededXp: needed, totalXp, progressPct };
}

function getUserStats(userId) {
  const data = ensureLoaded();
  const user = ensureUser(userId);
  const allEntries = Object.entries(data);
  const byBal = [...allEntries].sort((a, b) => b[1].balance - a[1].balance);
  const rank = byBal.findIndex(([id]) => id === userId) + 1;
  const byXp = [...allEntries].sort((a, b) => b[1].xp - a[1].xp);
  const xpRank = byXp.findIndex(([id]) => id === userId) + 1;
  return {
    balance: user.balance,
    xp: user.xp,
    wins: user.wins,
    losses: user.losses,
    games: user.games,
    rank: rank || 1,
    xpRank: xpRank || 1,
    totalUsers: allEntries.length,
    levelInfo: getLevelInfo(user.xp),
  };
}

function resetDaily(userId) {
  const user = ensureUser(userId);
  user.lastDaily = 0;
  save();
  return true;
}

function rollDailyReward() {
  const r = Math.random();
  if (r < 0.90) {
    const t = Math.pow(Math.random(), 1.35);
    return { amount: 4000 + Math.floor(t * 6001), rarity: "Comum", color: 0x22c55e };
  }
  if (r < 0.98) {
    const t = Math.pow(Math.random(), 1.8);
    return { amount: 10001 + Math.floor(t * 15000), rarity: "Incomum", color: 0x3b82f6 };
  }
  if (r < 0.997) {
    const t = Math.pow(Math.random(), 2.2);
    return { amount: 25001 + Math.floor(t * 25000), rarity: "Raro", color: 0x8b5cf6 };
  }
  if (r < 0.9998) {
    const t = Math.pow(Math.random(), 2.5);
    return { amount: 50001 + Math.floor(t * 49999), rarity: "Épico", color: 0xec4899 };
  }
  return { amount: 100000, rarity: "🌟 LENDÁRIO", color: 0xf59e0b };
}

function claimDaily(userId) {
  const user = ensureUser(userId);
  const now = Date.now();
  const remaining = DAILY_COOLDOWN_MS - (now - user.lastDaily);
  if (remaining > 0) {
    return { ok: false, remainingMs: remaining, balance: user.balance };
  }
  const rolled = rollDailyReward();
  user.balance += rolled.amount;
  user.xp += 15;
  user.lastDaily = now;
  save();
  return {
    ok: true,
    reward: rolled.amount,
    rarity: rolled.rarity,
    color: rolled.color,
    balance: user.balance,
  };
}

function getTopBalances(limit = 10) {
  const data = ensureLoaded();
  return Object.entries(data)
    .map(([userId, info]) => ({ userId, balance: info.balance || 0, xp: info.xp || 0 }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, limit);
}

function getTopByXp(limit = 10) {
  const data = ensureLoaded();
  return Object.entries(data)
    .map(([userId, info]) => ({ userId, balance: info.balance || 0, xp: info.xp || 0, levelInfo: getLevelInfo(info.xp || 0) }))
    .sort((a, b) => b.xp - a.xp)
    .slice(0, limit);
}

function formatPhotons(amount) {
  return `${Math.floor(Number(amount) || 0).toLocaleString("pt-BR")} ${CURRENCY_NAME}`;
}

module.exports = {
  getBalance,
  addBalance,
  setBalance,
  giveAllBalance,
  recordGame,
  getLevelInfo,
  getUserStats,
  resetDaily,
  rollDailyReward,
  claimDaily,
  getTopBalances,
  getTopByXp,
  formatPhotons,
  STARTING_PHOTONS,
  CURRENCY_NAME,
  CURRENCY_EMOJI,
};
