const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
} = require("discord.js");
const { getBalance, addBalance, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");

const ROWS = 4;
const COLS = 5;
const TOTAL_TILES = ROWS * COLS;
const GAME_TTL_MS = 5 * 60 * 1000;

const activeGames = new Map();

function calculateMultiplier(bombs, safeRevealed) {
  if (safeRevealed <= 0) return 1;
  let odds = 1;
  for (let i = 0; i < safeRevealed; i++) {
    odds *= (TOTAL_TILES - i) / (TOTAL_TILES - bombs - i);
  }
  return Math.max(1.01, Math.floor(odds * 0.96 * 100) / 100);
}

function generateBombs(count) {
  const pool = Array.from({ length: TOTAL_TILES }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return new Set(pool.slice(0, count));
}

function buildEmbed(game, status = "playing") {
  const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
  const potential = Math.floor(game.bet * mult);
  const balance = getBalance(game.userId);

  const embed = new EmbedBuilder()
    .setTitle("💣 Vênus · Mines")
    .setFooter({ text: `Saldo: ${formatPhotons(balance)}` });

  if (status === "playing") {
    embed
      .setColor(0x5865f2)
      .setDescription(
        [
          `Jogador: <@${game.userId}>`,
          `Bombas: **${game.bombs.size}** · Diamantes: **${game.revealed.size}/${TOTAL_TILES - game.bombs.size}**`,
          `Aposta: **${formatPhotons(game.bet)}** · Multiplicador: **${mult.toFixed(2)}x**`,
          `Retirada atual: **${CURRENCY_EMOJI} ${formatPhotons(potential)}**`,
        ].join("\n")
      );
  } else if (status === "cashed") {
    embed
      .setColor(0x23a55a)
      .setDescription(
        [
          `🎉 <@${game.userId}> retirou a tempo e ganhou **+${formatPhotons(game.payout)}** (**${mult.toFixed(2)}x**)!`,
          `Bombas: **${game.bombs.size}** · Acertos: **${game.revealed.size}**`,
        ].join("\n")
      );
  } else if (status === "won") {
    embed
      .setColor(0xf0b232)
      .setDescription(
        `🏆 **Campo limpo!** <@${game.userId}> achou todos os diamantes e levou **+${formatPhotons(game.payout)}** (**${mult.toFixed(2)}x**)!`
      );
  } else if (status === "lost") {
    embed
      .setColor(0xda373c)
      .setDescription(
        [
          `💥 **BOOM!** <@${game.userId}> acertou uma bomba e perdeu **${formatPhotons(game.bet)}**.`,
          `Acertos antes da bomba: **${game.revealed.size}**`,
        ].join("\n")
      );
  }

  return embed;
}

function buildComponents(game, finished = false) {
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < COLS; c++) {
      const idx = r * COLS + c;
      const isRevealed = game.revealed.has(idx);
      const isBomb = game.bombs.has(idx);
      const isHitBomb = game.hitIndex === idx;

      const btn = new ButtonBuilder().setCustomId(`mines:${game.id}:tile:${idx}`);
      if (isHitBomb) {
        btn.setEmoji("💥").setStyle(ButtonStyle.Danger).setDisabled(true);
      } else if (isRevealed) {
        btn.setEmoji("💎").setStyle(ButtonStyle.Success).setDisabled(true);
      } else if (finished && isBomb) {
        btn.setEmoji("💣").setStyle(ButtonStyle.Danger).setDisabled(true);
      } else if (finished) {
        btn.setEmoji("▫️").setStyle(ButtonStyle.Secondary).setDisabled(true);
      } else {
        btn.setEmoji("❔").setStyle(ButtonStyle.Secondary);
      }
      row.addComponents(btn);
    }
    rows.push(row);
  }

  const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
  const potential = Math.floor(game.bet * mult);
  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mines:${game.id}:cashout`)
        .setLabel(game.revealed.size > 0 ? `Retirar (${potential.toLocaleString("pt-BR")})` : "Retirar")
        .setEmoji(CURRENCY_EMOJI)
        .setStyle(ButtonStyle.Success)
        .setDisabled(finished || game.revealed.size === 0),
      new ButtonBuilder()
        .setCustomId(`mines:${game.id}:giveup`)
        .setLabel("Encerrar")
        .setEmoji("🏳️")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(finished)
    )
  );
  return rows;
}

function startGame(userId, bombCount, bet) {
  const safeBombs = Math.max(1, Math.min(TOTAL_TILES - 1, Math.floor(bombCount)));
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(userId);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(userId, -safeBet);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const game = {
    id,
    userId,
    bet: safeBet,
    bombs: generateBombs(safeBombs),
    revealed: new Set(),
    hitIndex: null,
    payout: 0,
    updatedAt: Date.now(),
  };
  activeGames.set(id, game);
  return { payload: { embeds: [buildEmbed(game, "playing")], components: buildComponents(game, false) } };
}

setInterval(() => {
  const now = Date.now();
  for (const [id, game] of activeGames.entries()) {
    if (now - game.updatedAt > GAME_TTL_MS) activeGames.delete(id);
  }
}, 60 * 1000).unref?.();

module.exports = {
  aliases: ["mina", "campo"],
  usage: "v!mines [bombas] [aposta]",
  data: new SlashCommandBuilder()
    .setName("mines")
    .setDescription("Jogue Mines (Campo Minado) valendo Fótons fictícios.")
    .addIntegerOption((opt) =>
      opt.setName("bombas").setDescription("Quantidade de bombas (1 a 19)").setMinValue(1).setMaxValue(TOTAL_TILES - 1)
    )
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = startGame(
      interaction.user.id,
      interaction.options.getInteger("bombas") ?? 3,
      interaction.options.getInteger("aposta") ?? 100
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const bombs = Number(args[0]) || 3;
    const bet = Number(args[1]) || 100;
    const res = startGame(message.author.id, bombs, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, gameId, action, tileStr] = interaction.customId.split(":");
    const game = activeGames.get(gameId);
    if (!game) {
      return interaction.reply({ content: "Essa partida já encerrou ou expirou. Use `/mines` ou `v!mines`!", ephemeral: true });
    }
    if (interaction.user.id !== game.userId) {
      return interaction.reply({ content: "Essa partida é de outro jogador!", ephemeral: true });
    }
    game.updatedAt = Date.now();

    if (action === "giveup") {
      activeGames.delete(gameId);
      if (game.revealed.size === 0) {
        addBalance(game.userId, game.bet);
        return interaction.update({
          embeds: [
            new EmbedBuilder()
              .setColor(0x80848e)
              .setTitle("💣 Vênus · Mines")
              .setDescription(`🏳️ <@${game.userId}> encerrou antes de abrir casas. Aposta devolvida!`),
          ],
          components: buildComponents(game, true),
        });
      }
      return interaction.update({ embeds: [buildEmbed(game, "lost")], components: buildComponents(game, true) });
    }

    if (action === "cashout") {
      if (game.revealed.size === 0) {
        return interaction.reply({ content: "Abra pelo menos uma casa antes de retirar!", ephemeral: true });
      }
      const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
      game.payout = Math.floor(game.bet * mult);
      addBalance(game.userId, game.payout);
      activeGames.delete(gameId);
      return interaction.update({ embeds: [buildEmbed(game, "cashed")], components: buildComponents(game, true) });
    }

    if (action === "tile") {
      const idx = Number(tileStr);
      if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_TILES || game.revealed.has(idx)) {
        return interaction.deferUpdate();
      }
      if (game.bombs.has(idx)) {
        game.hitIndex = idx;
        activeGames.delete(gameId);
        return interaction.update({ embeds: [buildEmbed(game, "lost")], components: buildComponents(game, true) });
      }
      game.revealed.add(idx);
      if (game.revealed.size >= TOTAL_TILES - game.bombs.size) {
        const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
        game.payout = Math.floor(game.bet * mult);
        addBalance(game.userId, game.payout);
        activeGames.delete(gameId);
        return interaction.update({ embeds: [buildEmbed(game, "won")], components: buildComponents(game, true) });
      }
      return interaction.update({ embeds: [buildEmbed(game, "playing")], components: buildComponents(game, false) });
    }
  },
};
