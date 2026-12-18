const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const OPTIONS = {
  pedra: { label: "Pedra", emoji: "🪨", beats: "tesoura" },
  papel: { label: "Papel", emoji: "📄", beats: "pedra" },
  tesoura: { label: "Tesoura", emoji: "✂️", beats: "papel" },
};
const KEYS = Object.keys(OPTIONS);

function buildButtons(userId, bet) {
  return new ActionRowBuilder().addComponents(
    KEYS.map((k) =>
      new ButtonBuilder()
        .setCustomId(`jokenpo:play:${userId}:${k}:${bet}`)
        .setLabel(OPTIONS[k].label)
        .setEmoji(OPTIONS[k].emoji)
        .setStyle(ButtonStyle.Primary)
    )
  );
}

function playRound(user, choice, bet) {
  const safeChoice = OPTIONS[choice] ? choice : "pedra";
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(user.id);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(user.id, -safeBet);

  const botChoice = KEYS[Math.floor(Math.random() * KEYS.length)];
  let color = COLORS.MUTED;
  let title = "🤝 Empate!";
  let desc = `Aposta devolvida (**${formatPhotons(safeBet)}**).`;

  if (safeChoice === botChoice) {
    addBalance(user.id, safeBet);
    recordGame(user.id, null, 10);
  } else if (OPTIONS[safeChoice].beats === botChoice) {
    const payout = safeBet * 2;
    addBalance(user.id, payout);
    recordGame(user.id, true, 20);
    color = COLORS.SUCCESS;
    title = "🏆 Você venceu!";
    desc = `Você ganhou **+${formatPhotons(payout)}** contra a Vênus!`;
  } else {
    recordGame(user.id, false, 10);
    color = COLORS.DANGER;
    title = "💥 A Vênus venceu!";
    desc = `Você perdeu **${formatPhotons(safeBet)}**. Clique abaixo para jogar de novo!`;
  }

  const embed = createEmbed({
    color,
    title,
    description: desc,
    author: {
      name: user.displayName || user.globalName || user.username,
      iconURL: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : undefined,
    },
    footer: `Saldo atual: ${formatPhotons(getBalance(user.id))} · Vênus Jokenpô`,
  }).addFields(
    { name: "🧑 Você", value: `${OPTIONS[safeChoice].emoji} **${OPTIONS[safeChoice].label}**`, inline: true },
    { name: "✨ Vênus", value: `${OPTIONS[botChoice].emoji} **${OPTIONS[botChoice].label}**`, inline: true },
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(safeBet)}**`, inline: true }
  );

  return { payload: { embeds: [embed], components: [buildButtons(user.id, safeBet)] } };
}

module.exports = {
  aliases: ["ppt", "rps"],
  usage: "v!jokenpo [aposta]",
  data: new SlashCommandBuilder()
    .setName("jokenpo")
    .setDescription("Jogue Pedra, Papel ou Tesoura contra a Vênus valendo Fótons.")
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const bet = interaction.options.getInteger("aposta") ?? 100;
    const embed = createEmbed({
      color: COLORS.BRAND,
      title: "✂️ Jokenpô · Escolha sua jogada",
      description: `Aposta: **${CURRENCY_EMOJI} ${formatPhotons(bet)}**\nPrêmio de vitória: **2x**`,
      author: {
        name: interaction.user.displayName || interaction.user.globalName || interaction.user.username,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      },
      footer: `Saldo atual: ${formatPhotons(getBalance(interaction.user.id))} · Vênus Jokenpô`,
    });
    return interaction.reply({ embeds: [embed], components: [buildButtons(interaction.user.id, bet)] });
  },

  async executePrefix(message, args) {
    const bet = Number(args[0]) || 100;
    const embed = createEmbed({
      color: COLORS.BRAND,
      title: "✂️ Jokenpô · Escolha sua jogada",
      description: `Aposta: **${CURRENCY_EMOJI} ${formatPhotons(bet)}**\nPrêmio de vitória: **2x**`,
      author: {
        name: message.author.displayName || message.author.globalName || message.author.username,
        iconURL: message.author.displayAvatarURL({ size: 128 }),
      },
      footer: `Saldo atual: ${formatPhotons(getBalance(message.author.id))} · Vênus Jokenpô`,
    });
    return message.reply({ embeds: [embed], components: [buildButtons(message.author.id, bet)] });
  },

  async handleButton(interaction) {
    const [, action, ownerId, choice, betStr] = interaction.customId.split(":");
    if (action !== "play") return;
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: "Esse jogo é de outro jogador!", ephemeral: true });
    }
    const res = playRound(interaction.user, choice, Number(betStr) || 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.update(res.payload);
  },
};
