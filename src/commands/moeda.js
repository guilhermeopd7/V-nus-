const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

function playCoin(user, choice, bet) {
  const side = choice === "coroa" ? "coroa" : "cara";
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(user.id);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(user.id, -safeBet);
  const result = Math.random() < 0.5 ? "cara" : "coroa";
  const won = result === side;
  const payout = won ? safeBet * 2 : 0;
  if (won) addBalance(user.id, payout);
  recordGame(user.id, won, won ? 20 : 10);
  const nextBal = getBalance(user.id);

  const label = (s) => (s === "cara" ? "🙂 Cara" : "👑 Coroa");
  const embed = createEmbed({
    color: won ? COLORS.SUCCESS : COLORS.DANGER,
    title: won ? "🪙 Você acertou!" : "🪙 Não foi dessa vez...",
    description: won
      ? `Caiu **${label(result)}**! Você ganhou **+${formatPhotons(payout)}**.`
      : `Caiu **${label(result)}** e você perdeu **${formatPhotons(safeBet)}**.`,
    author: {
      name: user.displayName || user.globalName || user.username,
      iconURL: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : undefined,
    },
    footer: `Saldo atual: ${formatPhotons(nextBal)} · Vênus Moeda`,
  }).addFields(
    { name: "🎯 Sua escolha", value: `**${label(side)}**`, inline: true },
    { name: "🎲 Resultado", value: `**${label(result)}**`, inline: true },
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(safeBet)}**`, inline: true }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`moeda:play:${user.id}:cara:${safeBet}`)
      .setLabel("Cara")
      .setEmoji("🙂")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`moeda:play:${user.id}:coroa:${safeBet}`)
      .setLabel("Coroa")
      .setEmoji("👑")
      .setStyle(ButtonStyle.Secondary)
  );

  return { payload: { embeds: [embed], components: [row] } };
}

module.exports = {
  aliases: ["caraoucoroa", "coinflip", "cf"],
  usage: "v!moeda <cara|coroa> [aposta]",
  data: new SlashCommandBuilder()
    .setName("moeda")
    .setDescription("Jogue Cara ou Coroa valendo Fótons (prêmio 2x).")
    .addStringOption((opt) =>
      opt
        .setName("lado")
        .setDescription("Escolha cara ou coroa")
        .setRequired(true)
        .addChoices({ name: "Cara", value: "cara" }, { name: "Coroa", value: "coroa" })
    )
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = playCoin(
      interaction.user,
      interaction.options.getString("lado"),
      interaction.options.getInteger("aposta") ?? 100
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const side = (args[0] || "cara").toLowerCase().startsWith("co") ? "coroa" : "cara";
    const bet = Number(args[1]) || 100;
    const res = playCoin(message.author, side, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, action, ownerId, side, betStr] = interaction.customId.split(":");
    if (action !== "play") return;
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: "Esse botão é de outro jogador!", ephemeral: true });
    }
    const res = playCoin(interaction.user, side, Number(betStr) || 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.update(res.payload);
  },
};
