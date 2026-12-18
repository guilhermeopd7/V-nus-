const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
} = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

// 4x4 grid (16 tiles) + 1 control row = 5 rows total (Discord's maximum).
const ROWS = 4;
const COLS = 4;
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
  const totalSafe = TOTAL_TILES - game.bombs.size;

  const statusMeta = {
    playing: {
      color: COLORS.BRAND,
      title: "💣 Mines · Tabuleiro 4×4",
      desc: "Escolha uma casa abaixo para procurar diamantes 💎. Retire quando quiser!",
    },
    cashed: {
      color: COLORS.SUCCESS,
      title: "🎉 Retirada feita!",
      desc: `<@${game.userId}> garantiu **+${formatPhotons(game.payout)}** com **${mult.toFixed(2)}x**!`,
    },
    won: {
      color: COLORS.GOLD,
      title: "🏆 Campo limpo!",
      desc: `<@${game.userId}> encontrou todos os diamantes e levou **+${formatPhotons(game.payout)}** (**${mult.toFixed(2)}x**)!`,
    },
    lost: {
      color: COLORS.DANGER,
      title: "💥 BOOM! Você acertou uma bomba",
      desc: `<@${game.userId}> perdeu **${formatPhotons(game.bet)}**. Veja onde estavam os diamantes e bombas abaixo!`,
    },
  }[status];

  const embed = createEmbed({
    color: statusMeta.color,
    title: statusMeta.title,
    description: statusMeta.desc,
    author: {
      name: game.userName || "Jogador",
      iconURL: game.userAvatar || undefined,
    },
    footer: `Saldo atual: ${formatPhotons(balance)} · Vênus Mines`,
  });

  embed.addFields(
    { name: "💣 Bombas", value: `\`${game.bombs.size}\``, inline: true },
    { name: "💎 Diamantes", value: `\`${game.revealed.size}/${totalSafe}\``, inline: true },
    { name: "✖️ Multiplicador", value: `\`${mult.toFixed(2)}x\``, inline: true },
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(game.bet)}**`, inline: true },
    {
      name: status === "lost" ? "📉 Resultado" : status === "playing" ? "💰 Retirada atual" : "🏆 Prêmio",
      value:
        status === "lost"
          ? `**-${formatPhotons(game.bet)}**`
          : `**${CURRENCY_EMOJI} ${formatPhotons(status === "playing" ? potential : game.payout)}**`,
      inline: true,
    }
  );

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
        // Show unopened safe tiles as diamonds (muted grey) so the player sees every diamond.
        btn.setEmoji("💎").setStyle(ButtonStyle.Secondary).setDisabled(true);
      } else {
        btn.setEmoji("❔").setStyle(ButtonStyle.Secondary);
      }
      row.addComponents(btn);
    }
    rows.push(row);
  }

  if (finished) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`mines:restart:${game.userId}:${game.bombs.size}:${game.bet}`)
          .setLabel(`Jogar novamente (${game.bombs.size} bombas · ${game.bet.toLocaleString("pt-BR")})`)
          .setEmoji("🔄")
          .setStyle(ButtonStyle.Primary)
      )
    );
  } else {
    const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
    const potential = Math.floor(game.bet * mult);
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`mines:${game.id}:cashout`)
          .setLabel(game.revealed.size > 0 ? `Retirar (${potential.toLocaleString("pt-BR")})` : "Retirar")
          .setEmoji(CURRENCY_EMOJI)
          .setStyle(ButtonStyle.Success)
          .setDisabled(game.revealed.size === 0),
        new ButtonBuilder()
          .setCustomId(`mines:${game.id}:giveup`)
          .setLabel("Encerrar")
          .setEmoji("🏳️")
          .setStyle(ButtonStyle.Danger)
      )
    );
  }

  return rows;
}

function startGame(user, bombCount, bet) {
  const userId = user.id;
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
    userName: user.displayName || user.globalName || user.username,
    userAvatar: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : null,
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
    .setDescription("Jogue Mines (Campo Minado 4×4) valendo Fótons fictícios.")
    .addIntegerOption((opt) =>
      opt
        .setName("bombas")
        .setDescription(`Quantidade de bombas (1 a ${TOTAL_TILES - 1})`)
        .setMinValue(1)
        .setMaxValue(TOTAL_TILES - 1)
    )
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = startGame(
      interaction.user,
      interaction.options.getInteger("bombas") ?? 3,
      interaction.options.getInteger("aposta") ?? 100
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const bombs = Number(args[0]) || 3;
    const bet = Number(args[1]) || 100;
    const res = startGame(message.author, bombs, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const parts = interaction.customId.split(":");
    if (parts[1] === "restart") {
      const [, , ownerId, bombsStr, betStr] = parts;
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: "Só quem jogou essa partida pode reiniciar!", ephemeral: true });
      }
      const res = startGame(interaction.user, Number(bombsStr) || 3, Number(betStr) || 100);
      if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
      return interaction.update(res.payload);
    }

    const [, gameId, action, tileStr] = parts;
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
            createEmbed({
              color: COLORS.MUTED,
              title: "🏳️ Partida encerrada",
              description: `<@${game.userId}> saiu antes de abrir casas. Aposta devolvida (**${formatPhotons(game.bet)}**).`,
              author: { name: game.userName || "Jogador", iconURL: game.userAvatar || undefined },
              footer: `Saldo atual: ${formatPhotons(getBalance(game.userId))} · Vênus Mines`,
            }),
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
      recordGame(game.userId, true, 25);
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
        recordGame(game.userId, false, 10);
        return interaction.update({ embeds: [buildEmbed(game, "lost")], components: buildComponents(game, true) });
      }
      game.revealed.add(idx);
      if (game.revealed.size >= TOTAL_TILES - game.bombs.size) {
        const mult = calculateMultiplier(game.bombs.size, game.revealed.size);
        game.payout = Math.floor(game.bet * mult);
        addBalance(game.userId, game.payout);
        recordGame(game.userId, true, 40);
        activeGames.delete(gameId);
        return interaction.update({ embeds: [buildEmbed(game, "won")], components: buildComponents(game, true) });
      }
      return interaction.update({ embeds: [buildEmbed(game, "playing")], components: buildComponents(game, false) });
    }
  },
};
