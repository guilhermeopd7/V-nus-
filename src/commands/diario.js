const { SlashCommandBuilder } = require("discord.js");
const { claimDaily, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

function buildDaily(user) {
  const res = claimDaily(user.id);
  const avatar = typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : undefined;

  if (!res.ok) {
    const nextUnix = Math.floor((Date.now() + res.remainingMs) / 1000);
    return createEmbed({
      color: COLORS.GOLD,
      title: "⏳ Diário já resgatado",
      description: `Você já pegou sua recompensa de hoje! Volte <t:${nextUnix}:R>.`,
      author: { name: user.displayName || user.globalName || user.username, iconURL: avatar },
      footer: "Vênus · Recompensa Diária (4.000 a 100.000 Fótons)",
    }).addFields({
      name: `${CURRENCY_EMOJI} Saldo atual`,
      value: `**${formatPhotons(res.balance)}**`,
      inline: true,
    });
  }

  return createEmbed({
    color: res.color || COLORS.SUCCESS,
    title: `${CURRENCY_EMOJI} Recompensa diária resgatada!`,
    description: `Você resgatou entre **4.000** e **100.000 ${CURRENCY_NAME}** — quanto maior, mais raro!`,
    author: { name: user.displayName || user.globalName || user.username, iconURL: avatar },
    footer: "Volte em 24h para resgatar novamente · Vênus",
  }).addFields(
    { name: "🎁 Recebido", value: `**+${formatPhotons(res.reward)}**`, inline: true },
    { name: "💎 Raridade", value: `**${res.rarity}**`, inline: true },
    { name: `${CURRENCY_EMOJI} Novo saldo`, value: `**${formatPhotons(res.balance)}**`, inline: true }
  );
}

module.exports = {
  aliases: ["daily", "d"],
  usage: "v!diario",
  data: new SlashCommandBuilder()
    .setName("diario")
    .setDescription(`Resgate entre 4.000 e 100.000 ${CURRENCY_NAME} por dia (quanto maior, mais raro!).`),

  async execute(interaction) {
    return interaction.reply({ embeds: [buildDaily(interaction.user)] });
  },

  async executePrefix(message) {
    return message.reply({ embeds: [buildDaily(message.author)] });
  },
};
