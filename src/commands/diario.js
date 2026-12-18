const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { claimDaily, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");

function formatRemaining(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function buildDaily(userId) {
  const res = claimDaily(userId);
  if (!res.ok) {
    return new EmbedBuilder()
      .setColor(0xf0b232)
      .setTitle("⏳ Diário já resgatado")
      .setDescription(`Volte em **${formatRemaining(res.remainingMs)}** para pegar mais ${CURRENCY_NAME}.\nSaldo atual: **${CURRENCY_EMOJI} ${formatPhotons(res.balance)}**`);
  }
  return new EmbedBuilder()
    .setColor(0x23a55a)
    .setTitle(`${CURRENCY_EMOJI} Recompensa Diária`)
    .setDescription(`Você resgatou **+${formatPhotons(res.reward)}**!\nSaldo atual: **${CURRENCY_EMOJI} ${formatPhotons(res.balance)}**`);
}

module.exports = {
  aliases: ["daily", "d"],
  usage: "v!diario",
  data: new SlashCommandBuilder()
    .setName("diario")
    .setDescription(`Resgate sua recompensa diária de ${CURRENCY_NAME} (a cada 24h).`),

  async execute(interaction) {
    return interaction.reply({ embeds: [buildDaily(interaction.user.id)] });
  },

  async executePrefix(message) {
    return message.reply({ embeds: [buildDaily(message.author.id)] });
  },
};
