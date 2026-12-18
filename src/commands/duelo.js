const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const pendingDuels = new Map();

function buildChallenge(p1, p2, bet) {
  const safeBet = Math.max(10, Math.floor(bet));
  if (!p2 || p2.bot) return { error: "Desafie um jogador válido (não pode ser um bot)!" };
  if (p1.id === p2.id) return { error: "Você não pode duelar consigo mesmo!" };
  if (getBalance(p1.id) < safeBet) return { error: `Você não tem **${formatPhotons(safeBet)}**!` };
  if (getBalance(p2.id) < safeBet) return { error: `<@${p2.id}> não tem **${formatPhotons(safeBet)}** para aceitar!` };

  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  pendingDuels.set(id, { p1: p1.id, p2: p2.id, bet: safeBet, createdAt: Date.now() });

  const embed = createEmbed({
    color: COLORS.GOLD,
    title: "⚔️ Desafio de Duelo!",
    description: `<@${p1.id}> desafiou <@${p2.id}> para um duelo valendo **${CURRENCY_EMOJI} ${formatPhotons(safeBet)}** cada!\nQuem vencer leva o pote total de **${formatPhotons(safeBet * 2)}**.`,
    footer: "Vênus · Duelo",
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`duelo:accept:${id}`).setLabel("Aceitar").setEmoji("⚔️").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`duelo:decline:${id}`).setLabel("Recusar").setEmoji("✖️").setStyle(ButtonStyle.Danger)
  );

  return { payload: { content: `<@${p2.id}>`, embeds: [embed], components: [row] } };
}

setInterval(() => {
  const now = Date.now();
  for (const [id, d] of pendingDuels.entries()) {
    if (now - d.createdAt > 2 * 60 * 1000) pendingDuels.delete(id);
  }
}, 60 * 1000).unref?.();

module.exports = {
  aliases: ["x1"],
  usage: "v!duelo @jogador [aposta]",
  data: new SlashCommandBuilder()
    .setName("duelo")
    .setDescription("Desafie outro jogador para um duelo valendo Fótons.")
    .addUserOption((opt) => opt.setName("oponente").setDescription("Quem você quer desafiar").setRequired(true))
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Aposta de cada jogador").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = buildChallenge(
      interaction.user,
      interaction.options.getUser("oponente"),
      interaction.options.getInteger("aposta") ?? 100
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const opponent = message.mentions.users.first();
    const betArg = args.find((a) => /^\d+$/.test(a));
    const res = buildChallenge(message.author, opponent, Number(betArg) || 100);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, action, idOrP1, p2Id, betStr] = interaction.customId.split(":");

    if (action === "rematch") {
      if (interaction.user.id !== idOrP1 && interaction.user.id !== p2Id) {
        return interaction.reply({ content: "Só os dois duelistas podem pedir revanche!", ephemeral: true });
      }
      const otherId = interaction.user.id === idOrP1 ? p2Id : idOrP1;
      const otherUser = await interaction.client.users.fetch(otherId).catch(() => null);
      const res = buildChallenge(interaction.user, otherUser, Number(betStr) || 100);
      if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
      return interaction.reply(res.payload);
    }

    const duel = pendingDuels.get(idOrP1);
    if (!duel) {
      return interaction.reply({ content: "Esse desafio expirou ou já foi respondido.", ephemeral: true });
    }
    if (interaction.user.id !== duel.p2) {
      return interaction.reply({ content: "Apenas o jogador desafiado pode responder!", ephemeral: true });
    }

    pendingDuels.delete(idOrP1);
    if (action === "decline") {
      return interaction.update({
        embeds: [
          createEmbed({
            color: COLORS.MUTED,
            title: "🏳️ Duelo recusado",
            description: `<@${duel.p2}> recusou o desafio de <@${duel.p1}>.`,
            footer: "Vênus · Duelo",
          }),
        ],
        components: [],
      });
    }

    if (getBalance(duel.p1) < duel.bet || getBalance(duel.p2) < duel.bet) {
      return interaction.update({
        embeds: [
          createEmbed({
            color: COLORS.DANGER,
            title: "Saldo insuficiente",
            description: "Um dos jogadores não tem Fótons suficientes para iniciar o duelo.",
            footer: "Vênus · Duelo",
          }),
        ],
        components: [],
      });
    }

    addBalance(duel.p1, -duel.bet);
    addBalance(duel.p2, -duel.bet);
    const p1Roll = 1 + Math.floor(Math.random() * 100);
    const p2Roll = 1 + Math.floor(Math.random() * 100);

    let color = COLORS.MUTED;
    let title = "🤝 Empate no duelo!";
    let desc = `Ambos tiraram **${p1Roll}**! As apostas foram devolvidas.`;
    if (p1Roll === p2Roll) {
      addBalance(duel.p1, duel.bet);
      addBalance(duel.p2, duel.bet);
    } else {
      const winner = p1Roll > p2Roll ? duel.p1 : duel.p2;
      const loser = winner === duel.p1 ? duel.p2 : duel.p1;
      addBalance(winner, duel.bet * 2);
      recordGame(winner, true, 30);
      recordGame(loser, false, 10);
      color = COLORS.SUCCESS;
      title = "🏆 Vitória no duelo!";
      desc = `<@${winner}> venceu e levou o pote de **+${formatPhotons(duel.bet * 2)}**!`;
    }

    const embed = createEmbed({ color, title, description: desc, footer: "Vênus · Duelo" }).addFields(
      { name: `🎲 <@${duel.p1}>`, value: `\`${p1Roll}/100\``, inline: true },
      { name: `🎲 <@${duel.p2}>`, value: `\`${p2Roll}/100\``, inline: true }
    );
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`duelo:rematch:${duel.p1}:${duel.p2}:${duel.bet}`)
        .setLabel(`Revanche (${duel.bet.toLocaleString("pt-BR")})`)
        .setEmoji("🔄")
        .setStyle(ButtonStyle.Primary)
    );
    return interaction.update({ embeds: [embed], components: [row] });
  },
};
