const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const TICK_MS = 1200; // Safe interval for Discord message edits (avoids 429 rate limits)
const activeGames = new Map();

function generateCrashPoint() {
  // ~4% house edge; 1.00x instant crash rare, high multipliers possible up to 50x
  const r = Math.random();
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(50, Math.max(1.05, Math.floor(raw * 100) / 100));
}

function buildBar(mult) {
  const filled = Math.min(10, Math.max(1, Math.floor(Math.log2(mult + 1) * 2.5)));
  return "🟩".repeat(filled) + "⬛".repeat(10 - filled);
}

function buildPayload(game, status = "flying") {
  const potential = Math.floor(game.bet * game.mult);
  const bal = getBalance(game.userId);
  const bar = buildBar(game.mult);

  let color = COLORS.BRAND;
  let title = "🚀 Crash · Foguete em voo!";
  let desc = `${bar} **${game.mult.toFixed(2)}x**\n\nRetire antes que o foguete exploda!`;

  if (status === "cashed") {
    color = COLORS.SUCCESS;
    title = `🎉 Retirado em ${game.mult.toFixed(2)}x!`;
    desc = `${bar}\n\nVocê ganhou **+${formatPhotons(game.payout)}**! (teria caído em **${game.crashAt.toFixed(2)}x**)`;
  } else if (status === "crashed") {
    color = COLORS.DANGER;
    title = `💥 CRASH em ${game.crashAt.toFixed(2)}x!`;
    desc = `🟥🟥🟥🟥🟥🟥🟥🟥🟥🟥\n\nO foguete explodiu! Você perdeu **${formatPhotons(game.bet)}**.`;
  }

  const embed = createEmbed({
    color,
    title,
    description: desc,
    author: { name: game.userName || "Jogador", iconURL: game.userAvatar || undefined },
    footer: `Saldo atual: ${formatPhotons(bal)} · Vênus Crash`,
  }).addFields(
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(game.bet)}**`, inline: true },
    { name: "✖️ Multiplicador", value: `\`${game.mult.toFixed(2)}x\``, inline: true },
    {
      name: status === "crashed" ? "📉 Resultado" : "💰 Valor atual",
      value:
        status === "crashed"
          ? `**-${formatPhotons(game.bet)}**`
          : `**${CURRENCY_EMOJI} ${formatPhotons(status === "cashed" ? game.payout : potential)}**`,
      inline: true,
    }
  );

  const finished = status !== "flying";
  const row = finished
    ? new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`crash:restart:${game.userId}:${game.bet}`)
          .setLabel(`Jogar novamente (${game.bet.toLocaleString("pt-BR")})`)
          .setEmoji("🔄")
          .setStyle(ButtonStyle.Primary)
      )
    : new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`crash:${game.id}:cashout`)
          .setLabel(`Retirar (${potential.toLocaleString("pt-BR")})`)
          .setEmoji(CURRENCY_EMOJI)
          .setStyle(ButtonStyle.Success)
      );

  return { embeds: [embed], components: [row] };
}

function stopTimer(game) {
  if (game.timer) {
    clearInterval(game.timer);
    game.timer = null;
  }
}

function launchLoop(game, messageRef) {
  game.timer = setInterval(async () => {
    if (game.finished) {
      stopTimer(game);
      return;
    }
    const step = game.mult < 2 ? 0.14 : game.mult < 5 ? 0.28 : 0.65;
    game.mult = Math.round((game.mult + step + Math.random() * 0.08) * 100) / 100;

    if (game.mult >= game.crashAt) {
      game.mult = game.crashAt;
      game.finished = true;
      stopTimer(game);
      activeGames.delete(game.id);
      recordGame(game.userId, false, 10);
      await messageRef.edit(buildPayload(game, "crashed")).catch(() => {});
      return;
    }

    await messageRef.edit(buildPayload(game, "flying")).catch(() => {
      game.finished = true;
      stopTimer(game);
      activeGames.delete(game.id);
    });
  }, TICK_MS);
}

function startGame(user, bet) {
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(user.id);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(user.id, -safeBet);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const game = {
    id,
    userId: user.id,
    userName: user.displayName || user.globalName || user.username,
    userAvatar: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : null,
    bet: safeBet,
    mult: 1.0,
    crashAt: generateCrashPoint(),
    payout: 0,
    finished: false,
    timer: null,
  };
  activeGames.set(id, game);
  return { game, payload: buildPayload(game, "flying") };
}

module.exports = {
  aliases: ["foguete"],
  usage: "v!crash [aposta]",
  data: new SlashCommandBuilder()
    .setName("crash")
    .setDescription("Retire seus Fótons antes que o foguete exploda!")
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = startGame(interaction.user, interaction.options.getInteger("aposta") ?? 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    const msg = await interaction.reply({ ...res.payload, fetchReply: true });
    launchLoop(res.game, msg);
  },

  async executePrefix(message, args) {
    const bet = Number(args[0]) || 100;
    const res = startGame(message.author, bet);
    if (res.error) return message.reply(res.error);
    const msg = await message.reply(res.payload);
    launchLoop(res.game, msg);
  },

  async handleButton(interaction) {
    const parts = interaction.customId.split(":");
    if (parts[1] === "restart") {
      const [, , ownerId, betStr] = parts;
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: "Só quem jogou essa partida pode reiniciar!", ephemeral: true });
      }
      const res = startGame(interaction.user, Number(betStr) || 100);
      if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
      await interaction.update(res.payload);
      launchLoop(res.game, interaction.message);
      return;
    }

    const [, gameId, action] = parts;
    const game = activeGames.get(gameId);
    if (!game || game.finished) {
      return interaction.reply({ content: "Essa rodada já terminou!", ephemeral: true });
    }
    if (interaction.user.id !== game.userId) {
      return interaction.reply({ content: "Essa partida é de outro jogador!", ephemeral: true });
    }
    if (action === "cashout") {
      game.finished = true;
      stopTimer(game);
      activeGames.delete(gameId);
      game.payout = Math.floor(game.bet * game.mult);
      addBalance(game.userId, game.payout);
      recordGame(game.userId, true, 25);
      return interaction.update(buildPayload(game, "cashed"));
    }
  },
};
