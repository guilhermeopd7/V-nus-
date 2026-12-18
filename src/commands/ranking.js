const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getTopBalances, getTopByXp, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const MEDALS = ["🥇", "🥈", "🥉"];

function buildRanking(mode = "fotons") {
  const isXp = mode === "xp";
  const top = isXp ? getTopByXp(10) : getTopBalances(10);

  let desc = "Ninguém entrou no ranking ainda! Use `/diario` ou `/mines` para começar.";
  if (top.length > 0) {
    desc = top
      .map((entry, idx) => {
        const pos = MEDALS[idx] || `\`#${idx + 1}\``;
        if (isXp) {
          return `${pos} <@${entry.userId}> — **Nível ${entry.levelInfo.level}** (\`${entry.xp.toLocaleString("pt-BR")} XP\`)`;
        }
        return `${pos} <@${entry.userId}> — **${CURRENCY_EMOJI} ${formatPhotons(entry.balance)}**`;
      })
      .join("\n");
  }

  const embed = createEmbed({
    color: isXp ? COLORS.BRAND : COLORS.GOLD,
    title: isXp ? "⭐ Ranking de XP & Nível" : `🏆 Ranking de ${CURRENCY_NAME}`,
    description: desc,
    footer: `Mostrando top ${top.length} jogadores · Vênus`,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ranking:mode:fotons")
      .setLabel(CURRENCY_NAME)
      .setEmoji(CURRENCY_EMOJI)
      .setStyle(isXp ? ButtonStyle.Secondary : ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("ranking:mode:xp")
      .setLabel("XP / Nível")
      .setEmoji("⭐")
      .setStyle(isXp ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  aliases: ["top", "rank"],
  usage: "v!ranking [fotons|xp]",
  data: new SlashCommandBuilder()
    .setName("ranking")
    .setDescription(`Mostra o top 10 jogadores por ${CURRENCY_NAME} ou XP/Nível.`)
    .addStringOption((opt) =>
      opt
        .setName("tipo")
        .setDescription("Ordenar por Fótons ou XP")
        .addChoices({ name: "Fótons", value: "fotons" }, { name: "XP / Nível", value: "xp" })
    ),

  async execute(interaction) {
    const mode = interaction.options.getString("tipo") || "fotons";
    return interaction.reply(buildRanking(mode));
  },

  async executePrefix(message, args) {
    const mode = (args[0] || "").toLowerCase().includes("xp") ? "xp" : "fotons";
    return message.reply(buildRanking(mode));
  },

  async handleButton(interaction) {
    const [, action, mode] = interaction.customId.split(":");
    if (action !== "mode") return;
    return interaction.update(buildRanking(mode));
  },
};
