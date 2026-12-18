const { SlashCommandBuilder } = require("discord.js");
const { getUserStats, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

function buildProgressBar(pct) {
  const filled = Math.min(10, Math.max(0, Math.round(pct / 10)));
  return "▓".repeat(filled) + "░".repeat(10 - filled);
}

function buildProfile(user) {
  const stats = getUserStats(user.id);
  const { level, currentXp, neededXp, progressPct, totalXp } = stats.levelInfo;
  const winRate = stats.games > 0 ? `${Math.round((stats.wins / stats.games) * 100)}%` : "—";
  const avatar = typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 256 }) : undefined;

  return createEmbed({
    color: COLORS.BRAND,
    title: `🪪 Perfil de ${user.displayName || user.globalName || user.username}`,
    description: `**Nível ${level}** · \`${buildProgressBar(progressPct)}\` **${progressPct}%**\n\`${currentXp} / ${neededXp} XP\` (Total: **${totalXp.toLocaleString("pt-BR")} XP**)`,
    thumbnail: avatar,
    footer: `ID: ${user.id} · Vênus Perfil`,
  }).addFields(
    { name: `${CURRENCY_EMOJI} ${CURRENCY_NAME}`, value: `**${formatPhotons(stats.balance)}**`, inline: true },
    { name: "🏆 Rank Fótons", value: `**#${stats.rank}** / ${stats.totalUsers}`, inline: true },
    { name: "⭐ Rank XP", value: `**#${stats.xpRank}** / ${stats.totalUsers}`, inline: true },
    { name: "🎮 Partidas", value: `\`${stats.games}\``, inline: true },
    { name: "✅ Vitórias / ❌ Derrotas", value: `\`${stats.wins}\` / \`${stats.losses}\``, inline: true },
    { name: "📈 Taxa de vitória", value: `\`${winRate}\``, inline: true }
  );
}

module.exports = {
  aliases: ["profile", "p"],
  usage: "v!perfil [@jogador]",
  data: new SlashCommandBuilder()
    .setName("perfil")
    .setDescription("Mostra seu card de perfil com nível, XP, Fótons e estatísticas.")
    .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador para consultar")),

  async execute(interaction) {
    const target = interaction.options.getUser("usuario") ?? interaction.user;
    return interaction.reply({ embeds: [buildProfile(target)] });
  },

  async executePrefix(message) {
    const target = message.mentions.users.first() ?? message.author;
    return message.reply({ embeds: [buildProfile(target)] });
  },
};
