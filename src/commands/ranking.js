const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { getTopBalances, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");

const MEDALS = ["🥇", "🥈", "🥉"];

function buildRanking() {
  const top = getTopBalances(10);
  const embed = new EmbedBuilder()
    .setColor(0xf0b232)
    .setTitle(`🏆 Ranking de ${CURRENCY_NAME} · Vênus`);

  if (top.length === 0) {
    embed.setDescription("Ninguém entrou no ranking ainda! Use `v!diario` ou `v!mines` para começar.");
    return embed;
  }

  const lines = top.map((entry, idx) => {
    const pos = MEDALS[idx] || `**${idx + 1}.**`;
    return `${pos} <@${entry.userId}> — **${CURRENCY_EMOJI} ${formatPhotons(entry.balance)}**`;
  });
  embed.setDescription(lines.join("\n"));
  return embed;
}

module.exports = {
  aliases: ["top", "rank"],
  usage: "v!ranking",
  data: new SlashCommandBuilder()
    .setName("ranking")
    .setDescription(`Mostra o top 10 jogadores com mais ${CURRENCY_NAME}.`),

  async execute(interaction) {
    return interaction.reply({ embeds: [buildRanking()] });
  },

  async executePrefix(message) {
    return message.reply({ embeds: [buildRanking()] });
  },
};
