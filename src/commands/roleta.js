const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const COLOR_META = {
  vermelho: { label: "🔴 Vermelho", dot: "🔴", mult: 2 },
  preto: { label: "⚫ Preto", dot: "⚫", mult: 2 },
  verde: { label: "🟢 Verde", dot: "🟢", mult: 14 },
};
const recentColors = [];

function spinWheel() {
  const n = Math.floor(Math.random() * 15);
  if (n === 0) return { number: n, color: "verde" };
  return { number: n, color: n <= 7 ? "vermelho" : "preto" };
}

function playRoulette(user, choice, bet) {
  const safeChoice = COLOR_META[choice] ? choice : "vermelho";
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(user.id);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(user.id, -safeBet);

  const spin = spinWheel();
  recentColors.unshift(COLOR_META[spin.color].dot);
  if (recentColors.length > 5) recentColors.pop();

  const won = spin.color === safeChoice;
  const mult = COLOR_META[safeChoice].mult;
  const payout = won ? safeBet * mult : 0;
  if (won) addBalance(user.id, payout);
  recordGame(user.id, won, won ? 25 : 10);

  const historyText = recentColors.length ? recentColors.join(" ") : "—";
  const embed = createEmbed({
    color: won ? (spin.color === "verde" ? COLORS.GOLD : COLORS.SUCCESS) : COLORS.DANGER,
    title: won ? "🎡 Você acertou a cor!" : "🎡 A roleta não parou na sua cor",
    description: won
      ? `Caiu **${COLOR_META[spin.color].label} (${spin.number})**! Você ganhou **+${formatPhotons(payout)}** (**${mult}x**)!`
      : `Caiu **${COLOR_META[spin.color].label} (${spin.number})**. Você perdeu **${formatPhotons(safeBet)}**.`,
    author: {
      name: user.displayName || user.globalName || user.username,
      iconURL: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : undefined,
    },
    footer: `Saldo atual: ${formatPhotons(getBalance(user.id))} · Vênus Roleta`,
  }).addFields(
    { name: "🎯 Sua aposta", value: `**${COLOR_META[safeChoice].label}** (${mult}x)`, inline: true },
    { name: "🎡 Resultado", value: `**${COLOR_META[spin.color].label} #${spin.number}**`, inline: true },
    { name: "📜 Últimas 5", value: historyText, inline: true }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`roleta:spin:${user.id}:vermelho:${safeBet}`).setLabel("Vermelho (2x)").setEmoji("🔴").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`roleta:spin:${user.id}:preto:${safeBet}`).setLabel("Preto (2x)").setEmoji("⚫").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`roleta:spin:${user.id}:verde:${safeBet}`).setLabel("Verde (14x)").setEmoji("🟢").setStyle(ButtonStyle.Success)
  );

  return { payload: { embeds: [embed], components: [row] } };
}

module.exports = {
  aliases: ["roulette", "rol"],
  usage: "v!roleta <vermelho|preto|verde> [aposta]",
  data: new SlashCommandBuilder()
    .setName("roleta")
    .setDescription("Aposte na cor da roleta (Vermelho/Preto 2x, Verde 14x).")
    .addStringOption((opt) =>
      opt
        .setName("cor")
        .setDescription("Escolha a cor")
        .setRequired(true)
        .addChoices(
          { name: "Vermelho (2x)", value: "vermelho" },
          { name: "Preto (2x)", value: "preto" },
          { name: "Verde (14x)", value: "verde" }
        )
    )
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = playRoulette(
      interaction.user,
      interaction.options.getString("cor"),
      interaction.options.getInteger("aposta") ?? 100
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const raw = (args[0] || "vermelho").toLowerCase();
    const cor = raw.startsWith("p") ? "preto" : raw.startsWith("vd") || raw === "verde" ? "verde" : "vermelho";
    const bet = Number(args[1]) || 100;
    const res = playRoulette(message.author, cor, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, action, ownerId, cor, betStr] = interaction.customId.split(":");
    if (action !== "spin") return;
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: "Esse botão é de outro jogador!", ephemeral: true });
    }
    const res = playRoulette(interaction.user, cor, Number(betStr) || 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.update(res.payload);
  },
};
